import os
import requests
from rest_framework.decorators import api_view
from rest_framework.response import Response
from rest_framework import status
from django.views.decorators.csrf import csrf_exempt
from django.core.files.storage import default_storage
from django.conf import settings

@api_view(['GET'])
def health_check(request):
    return Response({"status": "Backend is running!"})

@csrf_exempt
@api_view(['POST'])
def gemini_chat(request):
    """FREE Gemini API endpoint"""
    api_key = os.environ.get("GEMINI_API_KEY")
    
    if not api_key:
        return Response(
            {"error": "GEMINI_API_KEY not set"}, 
            status=status.HTTP_500_INTERNAL_SERVER_ERROR
        )
    
    try:
        messages = request.data.get('messages', [])
        
        if not messages:
            return Response(
                {"error": "No messages provided"}, 
                status=status.HTTP_400_BAD_REQUEST
            )
        
        last_message = messages[-1]['content']
        
        gemini_url = f'https://generativelanguage.googleapis.com/v1/models/gemini-2.5-flash:generateContent?key={api_key}'
        
        payload = {
            'contents': [{
                'parts': [{
                    'text': last_message
                }]
            }]
        }
        
        response = requests.post(gemini_url, json=payload, timeout=30)
        
        if response.status_code != 200:
            return Response(
                {"error": f"Gemini API error: {response.text}"}, 
                status=response.status_code
            )
        
        data = response.json()
        text = data['candidates'][0]['content']['parts'][0]['text']
        
        return Response({
            'content': [{'text': text}]
        })
        
    except requests.RequestException as e:
        return Response(
            {"error": f"Request error: {str(e)}"}, 
            status=status.HTTP_502_BAD_GATEWAY
        )
    except (KeyError, IndexError) as e:
        return Response(
            {"error": f"Invalid response: {str(e)}"}, 
            status=status.HTTP_500_INTERNAL_SERVER_ERROR
        )

@csrf_exempt
@api_view(['POST'])
def openai_chat(request):
    """OpenAI Chat endpoint"""
    api_key = os.environ.get("OPENAI_API_KEY")
    
    if not api_key:
        return Response(
            {"error": "OpenAI API key not configured. Using Gemini instead."}, 
            status=status.HTTP_503_SERVICE_UNAVAILABLE
        )
    
    try:
        from .openai_service import chat_with_openai
        
        messages = request.data.get('messages', [])
        model = request.data.get('model', 'gpt-4o')
        temperature = float(request.data.get('temperature', 0.7))
        
        if not messages:
            return Response(
                {"error": "No messages provided"}, 
                status=status.HTTP_400_BAD_REQUEST
            )
        
        # Add system prompt for professional responses
        system_message = {
            "role": "system",
            "content": "You are Ask Raslan, a professional AI assistant. Provide clear, well-structured, and helpful responses."
        }
        
        all_messages = [system_message] + messages
        
        result = chat_with_openai(all_messages, model=model, temperature=temperature)
        
        return Response({
            'content': [{'text': result['content']}],
            'model': result['model'],
            'usage': result['usage']
        })
        
    except Exception as e:
        return Response(
            {"error": str(e)}, 
            status=status.HTTP_500_INTERNAL_SERVER_ERROR
        )

@csrf_exempt
@api_view(['POST'])
def openai_vision(request):
    """OpenAI Vision endpoint for image analysis"""
    api_key = os.environ.get("OPENAI_API_KEY")
    
    if not api_key:
        return Response(
            {"error": "OpenAI API key not configured"}, 
            status=status.HTTP_503_SERVICE_UNAVAILABLE
        )
    
    try:
        from .openai_service import chat_with_vision
        
        text_prompt = request.data.get('prompt', 'What is in this image?')
        image_url = request.data.get('image_url')
        model = request.data.get('model', 'gpt-4o')
        
        # Handle file upload
        image_file = request.FILES.get('image')
        image_path = None
        
        if image_file:
            # Save uploaded image temporarily
            file_path = default_storage.save(f'temp/{image_file.name}', image_file)
            image_path = os.path.join(settings.MEDIA_ROOT, file_path)
        
        if not image_path and not image_url:
            return Response(
                {"error": "No image provided"}, 
                status=status.HTTP_400_BAD_REQUEST
            )
        
        result = chat_with_vision(
            text_prompt=text_prompt,
            image_path=image_path,
            image_url=image_url,
            model=model
        )
        
        # Clean up temp file
        if image_path and os.path.exists(image_path):
            os.remove(image_path)
        
        return Response({
            'content': [{'text': result['content']}],
            'model': result['model'],
            'usage': result['usage']
        })
        
    except Exception as e:
        return Response(
            {"error": str(e)}, 
            status=status.HTTP_500_INTERNAL_SERVER_ERROR
        )