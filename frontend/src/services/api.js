const BASE_URL = 'http://127.0.0.1:8000/api/core';
const RAG_URL = 'http://127.0.0.1:8000/api/rag';

export async function fetchHealthCheck() {
  const response = await fetch(`${BASE_URL}/health/`);
  if (!response.ok) throw new Error('Health check failed');
  return response.json();
}

// Gemini Chat (Free)
export async function callGeminiChat(payload) {
  const response = await fetch(`${BASE_URL}/chat/`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Backend error: ${errorText}`);
  }

  return response.json();
}

// OpenAI Chat (Professional)
export async function callOpenAIChat(messages, model = 'gpt-4o', temperature = 0.7) {
  const response = await fetch(`${BASE_URL}/openai/chat/`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messages,
      model,
      temperature,
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`OpenAI error: ${errorText}`);
  }

  return response.json();
}

// OpenAI Vision (Image Analysis)
export async function analyzeImage(imageFile, prompt, model = 'gpt-4o') {
  const formData = new FormData();
  formData.append('image', imageFile);
  formData.append('prompt', prompt);
  formData.append('model', model);

  const response = await fetch(`${BASE_URL}/openai/vision/`, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Vision API error: ${errorText}`);
  }

  return response.json();
}

// RAG API Functions
export async function uploadDocument(file, strategy = 'recursive', chunkSize = 500, overlap = 50) {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('strategy', strategy);
  formData.append('chunk_size', chunkSize);
  formData.append('overlap', overlap);

  const response = await fetch(`${RAG_URL}/upload/`, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    const errorData = await response.json();
    throw new Error(errorData.error || 'Upload failed');
  }

  return response.json();
}

export async function listDocuments() {
  const response = await fetch(`${RAG_URL}/documents/`);
  if (!response.ok) throw new Error('Failed to fetch documents');
  return response.json();
}

export async function deleteDocument(docId) {
  const response = await fetch(`${RAG_URL}/documents/${docId}/`, {
    method: 'DELETE',
  });
  if (!response.ok) throw new Error('Failed to delete document');
  return response.json();
}

export async function ragChat(message, documentId, nResults = 3) {
  const response = await fetch(`${RAG_URL}/chat/`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      message,
      document_id: documentId,
      n_results: nResults,
    }),
  });

  if (!response.ok) {
    const errorData = await response.json();
    throw new Error(errorData.error || 'RAG chat failed');
  }

  return response.json();
}