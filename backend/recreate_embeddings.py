import os
import django

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'ask_raslan_backend.settings')
django.setup()

from rag.models import Document, Chunk
from rag.utils import add_chunks_to_db, get_chroma_client

# Get all documents
documents = Document.objects.all()
print(f"Found {documents.count()} documents in database\n")

for doc in documents:
    print(f"Processing: {doc.title}")
    print(f"Collection: {doc.collection_name}")
    
    # Get chunks
    chunks = Chunk.objects.filter(document=doc).order_by('chunk_index')
    chunk_texts = [chunk.content for chunk in chunks]
    
    print(f"Chunks in DB: {len(chunk_texts)}")
    
    if chunk_texts:
        # Delete old collection if exists
        try:
            client = get_chroma_client()
            client.delete_collection(doc.collection_name)
            print("Deleted old collection")
        except:
            pass
        
        # Create new embeddings
        try:
            count = add_chunks_to_db(doc.collection_name, chunk_texts, doc.id)
            doc.chunk_count = count
            doc.save()
            print(f"✅ Created embeddings for {count} chunks\n")
        except Exception as e:
            print(f"❌ Error: {e}\n")
    else:
        print("⚠️ No chunks found in database\n")

print("\n=== Verification ===")
client = get_chroma_client()
collections = client.list_collections()
print(f"Total collections in ChromaDB: {len(collections)}")
for col in collections:
    print(f"- {col.name}: {col.count()} items")