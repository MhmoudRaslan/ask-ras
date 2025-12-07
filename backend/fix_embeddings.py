import os
import django

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'ask_raslan_backend.settings')
django.setup()

from rag.models import Document, Chunk
from rag.utils import chroma_client, add_chunks_to_db

# Get the document
doc = Document.objects.get(id=1)
print(f"Processing: {doc.title}")
print(f"Collection name: {doc.collection_name}")

# Delete old collection if exists
try:
    chroma_client.delete_collection(doc.collection_name)
    print("Deleted old collection")
except:
    print("No old collection to delete")

# Get all chunks
chunks = Chunk.objects.filter(document=doc).order_by('chunk_index')
chunk_texts = [chunk.content for chunk in chunks]

print(f"\nFound {len(chunk_texts)} chunks")
for i, chunk in enumerate(chunk_texts):
    print(f"\nChunk {i+1} ({len(chunk)} chars):")
    print(chunk[:150] + "...")

# Create embeddings
print(f"\nCreating embeddings for collection: {doc.collection_name}")
try:
    count = add_chunks_to_db(doc.collection_name, chunk_texts, doc.id)
    print(f"✅ Successfully created embeddings for {count} chunks")
    
    # Verify it worked
    collection = chroma_client.get_collection(doc.collection_name)
    stored_count = collection.count()
    print(f"✅ Verified: {stored_count} chunks in ChromaDB")
    
    # Test a search
    from rag.utils import search_similar_chunks
    results = search_similar_chunks(doc.collection_name, "football", n_results=2)
    print(f"\n✅ Test search found {len(results)} results")
    if results:
        print(f"First result preview: {results[0][:100]}...")
    
except Exception as e:
    print(f"❌ Error: {e}")
    import traceback
    traceback.print_exc()