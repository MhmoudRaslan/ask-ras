import os
import PyPDF2
import docx
from langchain_text_splitters import RecursiveCharacterTextSplitter
from sentence_transformers import SentenceTransformer
import chromadb
from chromadb.config import Settings
from pathlib import Path

# Initialize embedding model (runs locally, free!)
embedding_model = SentenceTransformer('all-MiniLM-L6-v2')

# Get absolute path for ChromaDB
BASE_DIR = Path(__file__).resolve().parent.parent
CHROMA_PATH = BASE_DIR / "chroma_db"

# Ensure directory exists
CHROMA_PATH.mkdir(exist_ok=True)

print(f"ChromaDB storage path: {CHROMA_PATH}")

# Initialize ChromaDB with singleton pattern and persistent storage
_chroma_client = None

def get_chroma_client():
    global _chroma_client
    if _chroma_client is None:
        _chroma_client = chromadb.PersistentClient(
            path=str(CHROMA_PATH),
            settings=Settings(anonymized_telemetry=False)
        )
    return _chroma_client

chroma_client = get_chroma_client()

def extract_text_from_file(file_path, file_type):
    """Extract text from different file types"""
    text = ""
    
    if file_type == 'pdf':
        with open(file_path, 'rb') as file:
            pdf_reader = PyPDF2.PdfReader(file)
            for page in pdf_reader.pages:
                text += page.extract_text() + "\n"
    
    elif file_type == 'docx':
        doc = docx.Document(file_path)
        for para in doc.paragraphs:
            text += para.text + "\n"
    
    elif file_type == 'txt':
        with open(file_path, 'r', encoding='utf-8') as file:
            text = file.read()
    
    return text

def chunk_text(text, strategy='recursive', chunk_size=500, overlap=50):
    """
    Split text into chunks using different strategies
    
    Strategies:
    - 'recursive': Smart splitting (respects paragraphs, sentences)
    - 'fixed': Fixed-size chunks
    - 'overlapping': Fixed-size with overlap
    """
    
    if strategy == 'recursive':
        splitter = RecursiveCharacterTextSplitter(
            chunk_size=chunk_size,
            chunk_overlap=overlap,
            separators=["\n\n", "\n", ". ", " ", ""]
        )
        chunks = splitter.split_text(text)
    
    elif strategy == 'fixed':
        chunks = [text[i:i+chunk_size] for i in range(0, len(text), chunk_size)]
    
    elif strategy == 'overlapping':
        chunks = []
        start = 0
        while start < len(text):
            end = start + chunk_size
            chunks.append(text[start:end])
            start += chunk_size - overlap
    
    return chunks

def embed_text(text):
    """Generate embeddings using sentence-transformers"""
    return embedding_model.encode(text).tolist()

def create_collection(collection_name):
    """Create or get a ChromaDB collection"""
    client = get_chroma_client()
    try:
        collection = client.get_collection(collection_name)
        print(f"Collection '{collection_name}' already exists")
    except:
        collection = client.create_collection(
            name=collection_name,
            metadata={"hnsw:space": "cosine"}
        )
        print(f"Created new collection '{collection_name}'")
    return collection

def add_chunks_to_db(collection_name, chunks, document_id):
    """Add text chunks to ChromaDB with embeddings"""
    collection = create_collection(collection_name)
    
    print(f"Adding {len(chunks)} chunks to collection '{collection_name}'")
    
    embeddings = [embed_text(chunk) for chunk in chunks]
    ids = [f"{document_id}_chunk_{i}" for i in range(len(chunks))]
    metadatas = [{"chunk_index": i, "document_id": document_id} for i in range(len(chunks))]
    
    collection.add(
        embeddings=embeddings,
        documents=chunks,
        ids=ids,
        metadatas=metadatas
    )
    
    print(f"Successfully added {len(chunks)} chunks")
    return len(chunks)

def search_similar_chunks(collection_name, query, n_results=3):
    """Search for similar chunks using query"""
    client = get_chroma_client()
    try:
        collection = client.get_collection(collection_name)
        query_embedding = embed_text(query)
        
        print(f"Searching in collection '{collection_name}' for: {query[:50]}...")
        
        results = collection.query(
            query_embeddings=[query_embedding],
            n_results=n_results
        )
        
        found_docs = results['documents'][0] if results['documents'] else []
        print(f"Found {len(found_docs)} matching chunks")
        
        return found_docs
    except Exception as e:
        print(f"Search error: {e}")
        return []