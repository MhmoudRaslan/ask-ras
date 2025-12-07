import os
from rest_framework.decorators import api_view
from rest_framework.response import Response
from rest_framework import status
from django.core.files.storage import default_storage
from django.conf import settings
from .models import Document, Chunk
from .utils import (
    extract_text_from_file,
    chunk_text,
    add_chunks_to_db,
    search_similar_chunks
)
import requests

@api_view(['POST'])
def upload_document(request):
    """Upload and process a document"""
    try:
        file = request.FILES.get('file')
        strategy = request.data.get('strategy', 'recursive')
        chunk_size = int(request.data.get('chunk_size', 500))
        overlap = int(request.data.get('overlap', 50))
        
        if not file:
            return Response(
                {"error": "No file provided"},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        # Save file
        file_path = default_storage.save(f'documents/{file.name}', file)
        full_path = os.path.join(settings.MEDIA_ROOT, file_path)
        
        # Get file type
        file_ext = file.name.split('.')[-1].lower()
        if file_ext not in ['pdf', 'txt', 'docx']:
            return Response(
                {"error": "Unsupported file type. Use PDF, TXT, or DOCX"},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        # Extract text
        text = extract_text_from_file(full_path, file_ext)
        
        if not text.strip():
            return Response(
                {"error": "Could not extract text from file"},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        # Chunk text
        chunks = chunk_text(text, strategy, chunk_size, overlap)
        
        if not chunks:
            return Response(
                {"error": "No chunks created from file"},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        # Create document record
        collection_name = f"doc_{file.name.replace('.', '_').replace(' ', '_')}_{Document.objects.count()}"
        document = Document.objects.create(
            title=file.name,
            file=file_path,
            collection_name=collection_name
        )
        
        # Save chunks to database
        for i, chunk_content in enumerate(chunks):
            Chunk.objects.create(
                document=document,
                content=chunk_content,
                chunk_index=i
            )
        
        # Add to ChromaDB with embeddings
        chunk_count = add_chunks_to_db(collection_name, chunks, document.id)
        document.chunk_count = chunk_count
        document.save()
        
        return Response({
            "id": document.id,
            "title": document.title,
            "chunk_count": chunk_count,
            "strategy": strategy,
            "message": "Document processed successfully"
        })
        
    except Exception as e:
        return Response(
            {"error": str(e)},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR
        )

@api_view(['GET'])
def list_documents(request):
    """List all uploaded documents"""
    documents = Document.objects.all().order_by('-uploaded_at')
    return Response([{
        "id": doc.id,
        "title": doc.title,
        "chunk_count": doc.chunk_count,
        "uploaded_at": doc.uploaded_at,
        "collection_name": doc.collection_name
    } for doc in documents])

@api_view(['DELETE'])
def delete_document(request, doc_id):
    """Delete a document"""
    try:
        document = Document.objects.get(id=doc_id)
        
        # Delete file
        if document.file:
            if os.path.exists(document.file.path):
                os.remove(document.file.path)
        
        # Delete from ChromaDB
        from .utils import chroma_client
        try:
            chroma_client.delete_collection(document.collection_name)
        except:
            pass
        
        document.delete()
        
        return Response({"message": "Document deleted successfully"})
    except Document.DoesNotExist:
        return Response(
            {"error": "Document not found"},
            status=status.HTTP_404_NOT_FOUND
        )
    except Exception as e:
        return Response(
            {"error": str(e)},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR
        )

@api_view(['POST'])
def rag_chat(request):
    """Chat with documents using RAG"""
    try:
        message = request.data.get('message')
        document_id = request.data.get('document_id')
        n_results = int(request.data.get('n_results', 3))
        
        if not message:
            return Response(
                {"error": "No message provided"},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        if not document_id:
            return Response(
                {"error": "No document selected"},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        # Get document
        document = Document.objects.get(id=document_id)
        
        # Search for relevant chunks
        relevant_chunks = search_similar_chunks(
            document.collection_name,
            message,
            n_results
        )
        
        if not relevant_chunks:
            return Response(
                {"error": "No relevant information found"},
                status=status.HTTP_404_NOT_FOUND
            )
        # Search for relevant chunks
        relevant_chunks = search_similar_chunks(
            document.collection_name,
            message,
            n_results
        )

        # Add debug logging
        print(f"DEBUG: Collection name: {document.collection_name}")
        print(f"DEBUG: Query: {message}")
        print(f"DEBUG: Found {len(relevant_chunks)} chunks")
        if relevant_chunks:
            print(f"DEBUG: First chunk: {relevant_chunks[0][:100]}")
        # Build context from chunks
        context = "\n\n".join(relevant_chunks)
        
        # Check if OpenAI is available
        openai_key = os.environ.get("OPENAI_API_KEY")
        
        if openai_key:
            # Use OpenAI for better responses
            try:
                from core.openai_service import analyze_document_with_openai
                result = analyze_document_with_openai(context, message)
                
                return Response({
                    "answer": result['content'],
                    "context_chunks": relevant_chunks,
                    "document": document.title,
                    "usage": result.get('usage'),
                    "model": "OpenAI"
                })
            except Exception as e:
                # Fall back to Gemini if OpenAI fails
                pass
        
        # Use Gemini as fallback
        rag_prompt = f"""Based on the following context from the document "{document.title}", please answer the question.

Context:
{context}

Question: {message}

Answer based only on the context provided above. If the answer is not in the context, say so."""
        
        gemini_key = os.environ.get("GEMINI_API_KEY")
        gemini_url = f'https://generativelanguage.googleapis.com/v1/models/gemini-2.5-flash:generateContent?key={gemini_key}'
        
        payload = {
            'contents': [{
                'parts': [{
                    'text': rag_prompt
                }]
            }]
        }
        
        response = requests.post(gemini_url, json=payload, timeout=30)
        
        if response.status_code != 200:
            return Response(
                {"error": f"API error: {response.text}"},
                status=response.status_code
            )
        
        data = response.json()
        answer = data['candidates'][0]['content']['parts'][0]['text']
        
        return Response({
            "answer": answer,
            "context_chunks": relevant_chunks,
            "document": document.title,
            "model": "Gemini"
        })
        
    except Document.DoesNotExist:
        return Response(
            {"error": "Document not found"},
            status=status.HTTP_404_NOT_FOUND
        )
    except Exception as e:
        return Response(
            {"error": str(e)},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR
        )