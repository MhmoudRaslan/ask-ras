from django.urls import path
from . import views

urlpatterns = [
    path('health/', views.health_check, name='health_check'),
    path('chat/', views.gemini_chat, name='gemini_chat'),
    path('openai/chat/', views.openai_chat, name='openai_chat'),
    path('openai/vision/', views.openai_vision, name='openai_vision'),
]