from django.urls import path
from . import views

urlpatterns = [
    path('upload/', views.upload_document, name='upload_document'),
    path('documents/', views.list_documents, name='list_documents'),
    path('documents/<int:doc_id>/', views.delete_document, name='delete_document'),
    path('chat/', views.rag_chat, name='rag_chat'),
]