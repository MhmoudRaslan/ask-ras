import os
import base64
from openai import OpenAI

# Initialize client only when API key is available
def get_openai_client():
    api_key = os.environ.get("OPENAI_API_KEY")
    if not api_key:
        return None
    return OpenAI(api_key=api_key)

def chat_with_openai(messages, model="gpt-4o", temperature=0.7, max_tokens=2000):
    """
    Chat with OpenAI API
    Supports text, images, and files
    """
    client = get_openai_client()
    if not client:
        raise Exception("OpenAI API key not configured")
    
    try:
        response = client.chat.completions.create(
            model=model,
            messages=messages,
            temperature=temperature,
            max_tokens=max_tokens,
        )
        
        return {
            "content": response.choices[0].message.content,
            "model": response.model,
            "usage": {
                "prompt_tokens": response.usage.prompt_tokens,
                "completion_tokens": response.usage.completion_tokens,
                "total_tokens": response.usage.total_tokens,
            }
        }
    except Exception as e:
        raise Exception(f"OpenAI API error: {str(e)}")

def encode_image(image_path):
    """Encode image to base64 for OpenAI API"""
    with open(image_path, "rb") as image_file:
        return base64.b64encode(image_file.read()).decode('utf-8')

def chat_with_vision(text_prompt, image_path=None, image_url=None, model="gpt-4o"):
    """
    Chat with OpenAI Vision API
    Supports both image files and URLs
    """
    client = get_openai_client()
    if not client:
        raise Exception("OpenAI API key not configured")
    
    content = [{"type": "text", "text": text_prompt}]
    
    if image_path:
        ext = image_path.split('.')[-1].lower()
        mime_type = f"image/{ext}" if ext in ['png', 'jpg', 'jpeg', 'gif', 'webp'] else "image/jpeg"
        
        base64_image = encode_image(image_path)
        content.append({
            "type": "image_url",
            "image_url": {
                "url": f"data:{mime_type};base64,{base64_image}"
            }
        })
    elif image_url:
        content.append({
            "type": "image_url",
            "image_url": {
                "url": image_url
            }
        })
    
    messages = [{"role": "user", "content": content}]
    
    return chat_with_openai(messages, model=model)

def analyze_document_with_openai(document_text, query, model="gpt-4o"):
    """
    Analyze document with OpenAI
    More professional and detailed responses
    """
    client = get_openai_client()
    if not client:
        raise Exception("OpenAI API key not configured")
    
    system_prompt = """You are a professional document analyst and AI assistant. 
Your responses should be:
- Clear, concise, and well-structured
- Professional in tone
- Accurate and based only on the provided document
- Formatted with proper paragraphs and bullet points where appropriate
- Include relevant quotes from the document when helpful

When the document doesn't contain the answer, politely state that and offer to help with related questions."""

    messages = [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": f"""Based on the following document, please answer the question.

Document:
{document_text}

Question: {query}

Please provide a professional, well-structured response."""}
    ]
    
    return chat_with_openai(messages, model=model, temperature=0.3)