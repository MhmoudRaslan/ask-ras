import React, { useState, useRef, useEffect } from 'react';
import { Send, Moon, Sun, Menu, Plus, Trash2, Copy, Check, Upload, FileText, X, Camera } from 'lucide-react';

export default function AskRaslan() {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [darkMode, setDarkMode] = useState(true);
  const [conversations, setConversations] = useState([{ id: 1, name: 'New Chat', messages: [] }]);
  const [currentConvId, setCurrentConvId] = useState(1);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [copiedIndex, setCopiedIndex] = useState(null);
  
  // AI Mode Selection
  const [aiMode, setAiMode] = useState('openai');
  
  // RAG State
  const [ragMode, setRagMode] = useState(false);
  const [documents, setDocuments] = useState([]);
  const [selectedDoc, setSelectedDoc] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [showUploadModal, setShowUploadModal] = useState(false);
  
  // Image State
  const [selectedImage, setSelectedImage] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  
  const messagesEndRef = useRef(null);
  const textareaRef = useRef(null);
  const fileInputRef = useRef(null);
  const imageInputRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  useEffect(() => {
    const currentConv = conversations.find(c => c.id === currentConvId);
    if (currentConv) {
      setMessages(currentConv.messages);
    }
  }, [currentConvId, conversations]);

  useEffect(() => {
    if (ragMode) {
      loadDocuments();
    }
  }, [ragMode]);

  const loadDocuments = async () => {
    try {
      const response = await fetch('http://127.0.0.1:8000/api/rag/documents/');
      if (!response.ok) {
        console.warn('RAG backend not available');
        return;
      }
      const data = await response.json();
      setDocuments(data);
    } catch (error) {
      console.warn('RAG backend not available:', error.message);
      // Don't show error to user, just log it
    }
  };

  const handleFileUpload = async (event) => {
    const file = event.target.files[0];
    if (!file) return;

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('strategy', 'recursive');
      formData.append('chunk_size', '500');
      formData.append('overlap', '50');

      const response = await fetch('http://127.0.0.1:8000/api/rag/upload/', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) throw new Error('Upload failed');

      const data = await response.json();
      await loadDocuments();
      setShowUploadModal(false);
      
      const successMsg = {
        role: 'assistant',
        content: `✅ Document "${data.title}" uploaded successfully! Created ${data.chunk_count} chunks.`,
      };
      setMessages([...messages, successMsg]);
    } catch (error) {
      const errorMsg = {
        role: 'assistant',
        content: `❌ Error: ${error.message}`,
      };
      setMessages([...messages, errorMsg]);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleImageSelect = (event) => {
    const file = event.target.files[0];
    if (!file) return;

    setSelectedImage(file);
    const reader = new FileReader();
    reader.onloadend = () => {
      setImagePreview(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const removeImage = () => {
    setSelectedImage(null);
    setImagePreview(null);
    if (imageInputRef.current) imageInputRef.current.value = '';
  };

  const handleDeleteDocument = async (docId) => {
    try {
      await fetch(`http://127.0.0.1:8000/api/rag/documents/${docId}/`, {
        method: 'DELETE',
      });
      await loadDocuments();
      if (selectedDoc?.id === docId) {
        setSelectedDoc(null);
      }
    } catch (error) {
      console.error('Failed to delete document:', error);
    }
  };

  const handleSend = async () => {
    if ((!input.trim() && !selectedImage) || isLoading) return;
    if (ragMode && !selectedDoc) return;

    const userMessage = { 
      role: 'user', 
      content: input || 'Analyze this image',
      image: imagePreview 
    };
    const newMessages = [...messages, userMessage];
    setMessages(newMessages);
    const currentInput = input;
    setInput('');
    setIsLoading(true);

    try {
      let result;
      
      if (selectedImage && aiMode === 'openai') {
        const formData = new FormData();
        formData.append('image', selectedImage);
        formData.append('prompt', currentInput || 'Describe this image in detail');
        formData.append('model', 'gpt-4o');

        const response = await fetch('http://127.0.0.1:8000/api/core/openai/vision/', {
          method: 'POST',
          body: formData,
        });

        if (!response.ok) throw new Error('Vision API failed');
        result = await response.json();
        
        removeImage();
      } else if (ragMode && selectedDoc) {
        const response = await fetch('http://127.0.0.1:8000/api/rag/chat/', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: currentInput,
            document_id: selectedDoc.id,
            n_results: 3,
          }),
        });

        if (!response.ok) throw new Error('RAG chat failed');
        result = await response.json();

        const assistantMessage = {
          role: 'assistant',
          content: result.answer,
          context: result.context_chunks,
          usage: result.usage,
        };
        setMessages([...newMessages, assistantMessage]);
        setIsLoading(false);
        return;
      } else if (aiMode === 'openai') {
        const apiMessages = newMessages
          .filter(m => !m.image)
          .map(m => ({ role: m.role, content: m.content }));

        const response = await fetch('http://127.0.0.1:8000/api/core/openai/chat/', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            messages: apiMessages,
            model: 'gpt-4o',
            temperature: 0.7,
          }),
        });

        if (!response.ok) throw new Error('OpenAI chat failed');
        result = await response.json();
      } else {
        const payload = {
          messages: newMessages.map(m => ({ role: m.role, content: m.content })),
        };

        const response = await fetch('http://127.0.0.1:8000/api/core/chat/', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

        if (!response.ok) throw new Error('Chat failed');
        result = await response.json();
      }

      const assistantMessage = {
        role: 'assistant',
        content: result.content[0].text,
        model: result.model,
        usage: result.usage,
      };

      const updatedMessages = [...newMessages, assistantMessage];
      setMessages(updatedMessages);

      setConversations(prev =>
        prev.map(conv =>
          conv.id === currentConvId
            ? { ...conv, messages: updatedMessages, name: conv.name === 'New Chat' ? currentInput.slice(0, 30) + '...' : conv.name }
            : conv
        )
      );
    } catch (error) {
      const errorMessage = {
        role: 'assistant',
        content: `❌ Error: ${error.message}`,
      };
      setMessages([...newMessages, errorMessage]);
    } finally {
      setIsLoading(false);
    }
  };

  const newConversation = () => {
    const newId = Math.max(...conversations.map(c => c.id), 0) + 1;
    setConversations([...conversations, { id: newId, name: 'New Chat', messages: [] }]);
    setCurrentConvId(newId);
  };

  const deleteConversation = (id) => {
    if (conversations.length === 1) return;
    const filtered = conversations.filter(c => c.id !== id);
    setConversations(filtered);
    if (currentConvId === id) {
      setCurrentConvId(filtered[0].id);
    }
  };

  const clearChat = () => {
    setMessages([]);
    setConversations(prev =>
      prev.map(conv =>
        conv.id === currentConvId ? { ...conv, messages: [], name: 'New Chat' } : conv
      )
    );
  };

  const copyMessage = (content, index) => {
    navigator.clipboard.writeText(content);
    setCopiedIndex(index);
    setTimeout(() => setCopiedIndex(null), 2000);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const renderMessage = (content) => {
    const codeBlockRegex = /```(\w+)?\n([\s\S]+?)```/g;
    const parts = [];
    let lastIndex = 0;
    let match;

    while ((match = codeBlockRegex.exec(content)) !== null) {
      if (match.index > lastIndex) {
        parts.push({ type: 'text', content: content.slice(lastIndex, match.index) });
      }
      parts.push({ type: 'code', language: match[1] || 'text', content: match[2].trim() });
      lastIndex = match.index + match[0].length;
    }

    if (lastIndex < content.length) {
      parts.push({ type: 'text', content: content.slice(lastIndex) });
    }

    return parts.map((part, i) => {
      if (part.type === 'code') {
        return (
          <div key={i} className="my-4">
            <div className={`flex items-center justify-between px-3 py-2 ${darkMode ? 'bg-gray-900 border-b border-gray-700' : 'bg-gray-100 border-b border-gray-200'} rounded-t-lg`}>
              <span className="text-xs font-medium uppercase tracking-wider opacity-70">{part.language}</span>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(part.content);
                }}
                className={`text-xs px-2 py-1 rounded ${darkMode ? 'hover:bg-gray-800' : 'hover:bg-gray-200'}`}
              >
                Copy
              </button>
            </div>
            <pre className={`${darkMode ? 'bg-gray-900' : 'bg-gray-100'} p-4 rounded-b-lg overflow-x-auto`}>
              <code className="text-sm font-mono leading-relaxed">{part.content}</code>
            </pre>
          </div>
        );
      }
      
      // Enhanced text rendering with formatting
      const lines = part.content.split('\n');
      return (
        <div key={i} className="prose prose-sm max-w-none">
          {lines.map((line, j) => {
            // Headings
            if (line.startsWith('### ')) {
              return (
                <h3 key={j} className="text-lg font-bold mt-4 mb-2 flex items-center gap-2">
                  <span className="text-purple-500">●</span>
                  {line.replace('### ', '')}
                </h3>
              );
            }
            if (line.startsWith('## ')) {
              return (
                <h2 key={j} className="text-xl font-bold mt-5 mb-3 flex items-center gap-2">
                  <span className="text-purple-500">▸</span>
                  {line.replace('## ', '')}
                </h2>
              );
            }
            if (line.startsWith('# ')) {
              return (
                <h1 key={j} className="text-2xl font-bold mt-6 mb-4">
                  {line.replace('# ', '')}
                </h1>
              );
            }
            
            // Bullet points
            if (line.match(/^[•\-\*]\s/)) {
              return (
                <div key={j} className="flex items-start gap-2 my-2 ml-4">
                  <span className="text-purple-500 mt-1">•</span>
                  <span className="flex-1">{line.replace(/^[•\-\*]\s/, '')}</span>
                </div>
              );
            }
            
            // Numbered lists
            if (line.match(/^\d+\.\s/)) {
              const number = line.match(/^\d+/)[0];
              return (
                <div key={j} className="flex items-start gap-3 my-2 ml-4">
                  <span className="text-purple-500 font-semibold min-w-[20px]">{number}.</span>
                  <span className="flex-1">{line.replace(/^\d+\.\s/, '')}</span>
                </div>
              );
            }
            
            // Bold text **text**
            let formattedLine = line.replace(/\*\*(.+?)\*\*/g, '<strong class="font-semibold">$1</strong>');
            
            // Italic text *text*
            formattedLine = formattedLine.replace(/\*(.+?)\*/g, '<em class="italic">$1</em>');
            
            // Inline code `code`
            formattedLine = formattedLine.replace(/`(.+?)`/g, `<code class="px-1.5 py-0.5 rounded text-sm ${darkMode ? 'bg-gray-700 text-purple-300' : 'bg-gray-200 text-purple-700'} font-mono">$1</code>`);
            
            // Empty lines create spacing
            if (line.trim() === '') {
              return <div key={j} className="h-3"></div>;
            }
            
            // Regular paragraphs
            return (
              <p 
                key={j} 
                className="leading-relaxed my-2"
                dangerouslySetInnerHTML={{ __html: formattedLine }}
              />
            );
          })}
        </div>
      );
    });
  };

  return (
    <div className={`flex h-screen overflow-hidden ${darkMode ? 'bg-gray-950 text-white' : 'bg-gray-50 text-gray-900'}`}>
      <div className={`${sidebarOpen ? 'w-64' : 'w-0'} transition-all duration-300 ${darkMode ? 'bg-gray-900' : 'bg-white'} border-r ${darkMode ? 'border-gray-800' : 'border-gray-200'} overflow-hidden flex flex-col`}>
        <div className="p-4 space-y-2 flex-1 overflow-hidden flex flex-col">
          <button
            onClick={newConversation}
            className={`w-full flex items-center gap-2 p-3 rounded-lg ${darkMode ? 'bg-gray-800 hover:bg-gray-700' : 'bg-gray-100 hover:bg-gray-200'} transition`}
          >
            <Plus size={20} />
            <span>New Chat</span>
          </button>
          <div className="space-y-1 flex-1 overflow-y-auto">
            {conversations.map(conv => (
              <div
                key={conv.id}
                className={`flex items-center gap-2 p-3 rounded-lg cursor-pointer ${currentConvId === conv.id ? (darkMode ? 'bg-gray-800' : 'bg-gray-200') : (darkMode ? 'hover:bg-gray-800' : 'hover:bg-gray-100')} transition group`}
              >
                <div className="flex-1 truncate" onClick={() => setCurrentConvId(conv.id)}>
                  {conv.name}
                </div>
                <button
                  onClick={(e) => { e.stopPropagation(); deleteConversation(conv.id); }}
                  className="opacity-0 group-hover:opacity-100 transition"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="flex-1 flex flex-col">
        <div className={`flex items-center justify-between p-4 border-b ${darkMode ? 'border-gray-800 bg-gray-900' : 'border-gray-200 bg-white'}`}>
          <div className="flex items-center gap-4">
            <button onClick={() => setSidebarOpen(!sidebarOpen)}>
              <Menu size={24} />
            </button>
            <h1 className="text-2xl font-bold bg-gradient-to-r from-purple-400 to-pink-600 bg-clip-text text-transparent">
              Ask Raslan
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={aiMode}
              onChange={(e) => setAiMode(e.target.value)}
              className={`px-3 py-2 rounded-lg text-sm ${darkMode ? 'bg-gray-800' : 'bg-gray-200'}`}
              disabled={ragMode}
            >
              <option value="openai">OpenAI Pro</option>
              <option value="gemini">Gemini Free</option>
            </select>
            <button
              onClick={() => setRagMode(!ragMode)}
              className={`px-3 py-2 rounded-lg text-sm transition ${
                ragMode
                  ? 'bg-gradient-to-r from-purple-500 to-pink-600 text-white'
                  : darkMode ? 'bg-gray-800 hover:bg-gray-700' : 'bg-gray-200 hover:bg-gray-300'
              }`}
            >
              {ragMode ? 'RAG' : 'Chat'}
            </button>
            <button
              onClick={clearChat}
              className={`p-2 rounded-lg ${darkMode ? 'hover:bg-gray-800' : 'hover:bg-gray-100'} transition`}
            >
              <Trash2 size={20} />
            </button>
            <button
              onClick={() => setDarkMode(!darkMode)}
              className={`p-2 rounded-lg ${darkMode ? 'hover:bg-gray-800' : 'hover:bg-gray-100'} transition`}
            >
              {darkMode ? <Sun size={20} /> : <Moon size={20} />}
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {ragMode && (
            <div className={`p-4 rounded-lg ${darkMode ? 'bg-gray-800' : 'bg-blue-50'}`}>
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-semibold flex items-center gap-2">
                  <FileText size={20} />
                  Documents ({documents.length})
                </h3>
                <button
                  onClick={() => setShowUploadModal(true)}
                  className="px-3 py-1 rounded bg-gradient-to-r from-purple-500 to-pink-600 text-white text-sm"
                >
                  <Upload size={16} className="inline mr-1" />
                  Upload
                </button>
              </div>
              
              {documents.length === 0 ? (
                <p className={darkMode ? 'text-gray-400' : 'text-gray-600'}>Upload a document to start</p>
              ) : (
                <div className="space-y-2">
                  {documents.map(doc => (
                    <div
                      key={doc.id}
                      className={`p-3 rounded cursor-pointer ${
                        selectedDoc?.id === doc.id
                          ? 'bg-gradient-to-r from-purple-500 to-pink-600 text-white'
                          : darkMode ? 'bg-gray-700' : 'bg-white'
                      }`}
                      onClick={() => setSelectedDoc(doc)}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex-1">
                          <p className="font-medium">{doc.title}</p>
                          <p className="text-xs opacity-75">{doc.chunk_count} chunks</p>
                        </div>
                        <button
                          onClick={(e) => { e.stopPropagation(); handleDeleteDocument(doc.id); }}
                          className="p-1 rounded hover:bg-white/20"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
          
          {messages.length === 0 ? (
            <div className="flex items-center justify-center h-full">
              <div className="text-center space-y-4">
                <h2 className="text-4xl font-bold bg-gradient-to-r from-purple-400 to-pink-600 bg-clip-text text-transparent">
                  Ask Raslan
                </h2>
                <p className={darkMode ? 'text-gray-400' : 'text-gray-600'}>
                  {ragMode 
                    ? selectedDoc
                      ? `📄 Chat with: ${selectedDoc.title}`
                      : '👆 Select a document above to start chatting'
                    : aiMode === 'openai'
                    ? '✨ Professional AI assistant powered by OpenAI GPT-4o'
                    : '💚 Free AI assistant powered by Gemini'}
                </p>
                {aiMode === 'openai' && !ragMode && (
                  <p className={`text-sm ${darkMode ? 'text-gray-500' : 'text-gray-500'}`}>
                    📷 Image analysis • 💬 Professional responses • 🎯 Advanced reasoning
                  </p>
                )}
                {ragMode && !selectedDoc && documents.length > 0 && (
                  <p className="text-sm text-yellow-500 mt-2 animate-pulse">
                    ⚠️ Please select a document from the list above
                  </p>
                )}
              </div>
            </div>
          ) : (
            messages.map((msg, idx) => (
              <div key={idx} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'} animate-fadeIn`}>
                <div className={`max-w-3xl p-5 rounded-2xl shadow-lg ${
                  msg.role === 'user'
                    ? 'bg-gradient-to-r from-purple-500 to-pink-600 text-white'
                    : darkMode ? 'bg-gradient-to-br from-gray-800 to-gray-900 border border-gray-700' : 'bg-white border border-gray-200'
                }`}>
                  {msg.image && (
                    <div className="mb-3">
                      <img src={msg.image} alt="Upload" className="rounded-lg max-w-sm border-2 border-white/20" />
                    </div>
                  )}
                  <div className="flex items-start gap-3">
                    <div className="flex-1 min-w-0">
                      {msg.role === 'assistant' && (
                        <div className="flex items-center gap-2 mb-3 pb-2 border-b border-gray-700/50">
                          <div className={`w-8 h-8 rounded-full flex items-center justify-center ${darkMode ? 'bg-purple-500/20' : 'bg-purple-100'}`}>
                            <span className="text-purple-500">✨</span>
                          </div>
                          <span className={`text-sm font-medium ${darkMode ? 'text-gray-400' : 'text-gray-600'}`}>
                            AI Assistant
                          </span>
                        </div>
                      )}
                      {renderMessage(msg.content)}
                    </div>
                    {msg.role === 'assistant' && (
                      <button
                        onClick={() => copyMessage(msg.content, idx)}
                        className={`p-2 rounded-lg ${darkMode ? 'hover:bg-gray-700' : 'hover:bg-gray-100'} transition flex-shrink-0`}
                        title="Copy message"
                      >
                        {copiedIndex === idx ? <Check size={18} className="text-green-500" /> : <Copy size={18} />}
                      </button>
                    )}
                  </div>
                  {msg.model && (
                    <div className={`mt-3 pt-3 border-t ${darkMode ? 'border-gray-700' : 'border-gray-200'} flex items-center gap-2 text-xs ${darkMode ? 'text-gray-500' : 'text-gray-400'}`}>
                      <span>🤖 {msg.model}</span>
                      {msg.usage && (
                        <>
                          <span>•</span>
                          <span>{msg.usage.total_tokens} tokens</span>
                        </>
                      )}
                    </div>
                  )}
                  {msg.context && (
                    <details className={`mt-4 ${darkMode ? 'text-gray-400' : 'text-gray-600'}`}>
                      <summary className="cursor-pointer hover:text-purple-500 transition font-medium flex items-center gap-2">
                        <span>📚</span>
                        View {msg.context.length} source chunks
                      </summary>
                      <div className="mt-3 space-y-2">
                        {msg.context.map((chunk, i) => (
                          <div key={i} className={`p-3 rounded-lg text-sm ${darkMode ? 'bg-gray-900/50 border border-gray-700' : 'bg-gray-50 border border-gray-200'}`}>
                            <div className="flex items-start gap-2">
                              <span className="text-purple-500 font-semibold text-xs">#{i + 1}</span>
                              <span className="flex-1 leading-relaxed">{chunk.substring(0, 200)}...</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </details>
                  )}
                </div>
              </div>
            ))
          )}
          {isLoading && (
            <div className="flex justify-start animate-fadeIn">
              <div className={`p-5 rounded-2xl shadow-lg ${darkMode ? 'bg-gradient-to-br from-gray-800 to-gray-900 border border-gray-700' : 'bg-white border border-gray-200'}`}>
                <div className="flex items-center gap-3">
                  <div className="flex gap-1">
                    <div className="w-2 h-2 rounded-full bg-purple-500 animate-bounce"></div>
                    <div className="w-2 h-2 rounded-full bg-purple-500 animate-bounce" style={{ animationDelay: '150ms' }}></div>
                    <div className="w-2 h-2 rounded-full bg-purple-500 animate-bounce" style={{ animationDelay: '300ms' }}></div>
                  </div>
                  <span className={`text-sm ${darkMode ? 'text-gray-400' : 'text-gray-600'}`}>Thinking...</span>
                </div>
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        <div className={`p-4 border-t ${darkMode ? 'border-gray-800 bg-gray-900' : 'border-gray-200 bg-white'}`}>
          {imagePreview && (
            <div className="mb-2 relative inline-block">
              <img src={imagePreview} alt="Preview" className="h-20 rounded-lg" />
              <button
                onClick={removeImage}
                className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full p-1"
              >
                <X size={16} />
              </button>
            </div>
          )}
          <div className={`flex gap-2 max-w-4xl mx-auto p-2 rounded-2xl ${darkMode ? 'bg-gray-800' : 'bg-gray-100'}`}>
            {aiMode === 'openai' && !ragMode && (
              <>
                <input
                  ref={imageInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleImageSelect}
                  className="hidden"
                />
                <button
                  onClick={() => imageInputRef.current?.click()}
                  className={`p-2 rounded-lg ${darkMode ? 'hover:bg-gray-700' : 'hover:bg-gray-200'} transition`}
                  title="Upload image"
                >
                  <Camera size={20} />
                </button>
              </>
            )}
            <textarea
              ref={textareaRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={
                ragMode && !selectedDoc 
                  ? "Select a document first..." 
                  : selectedImage 
                  ? "Describe what you want to know..." 
                  : "Ask anything..."
              }
              disabled={ragMode && !selectedDoc}
              className={`flex-1 bg-transparent outline-none resize-none p-2 ${
                darkMode ? 'text-white placeholder-gray-400' : 'text-gray-900'
              } ${ragMode && !selectedDoc ? 'cursor-not-allowed opacity-50' : ''}`}
              rows="1"
            />
            <button
              onClick={handleSend}
              disabled={(!input.trim() && !selectedImage) || isLoading || (ragMode && !selectedDoc)}
              className={`p-3 rounded-xl transition ${
                (input.trim() || selectedImage) && !isLoading && (!ragMode || selectedDoc)
                  ? 'bg-gradient-to-r from-purple-500 to-pink-600 text-white hover:scale-105'
                  : darkMode ? 'bg-gray-700 text-gray-500 cursor-not-allowed' : 'bg-gray-200 text-gray-400 cursor-not-allowed'
              }`}
              title={ragMode && !selectedDoc ? "Select a document first" : "Send message"}
            >
              <Send size={20} />
            </button>
          </div>
          <p className={`text-center text-xs mt-2 ${darkMode ? 'text-gray-500' : 'text-gray-400'}`}>
            {ragMode && selectedDoc 
              ? `💬 Chatting with: ${selectedDoc.title} • Press Enter to send` 
              : ragMode 
              ? '⚠️ Select a document to enable chat'
              : aiMode === 'openai'
              ? '✨ OpenAI GPT-4o • Press Enter to send'
              : '💚 Gemini • Press Enter to send'}
          </p>
        </div>
      </div>
      
      {showUploadModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={() => setShowUploadModal(false)}>
          <div 
            className={`${darkMode ? 'bg-gray-800' : 'bg-white'} rounded-lg p-6 max-w-md w-full mx-4`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xl font-bold">Upload Document</h3>
              <button onClick={() => setShowUploadModal(false)} className="p-1 rounded">
                <X size={20} />
              </button>
            </div>
            
            <div className="space-y-4">
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.txt,.docx"
                onChange={handleFileUpload}
                disabled={uploading}
                className={`w-full p-2 rounded border ${darkMode ? 'bg-gray-700' : 'bg-white'}`}
              />
              
              {uploading && (
                <div className="text-center">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-purple-500 mx-auto"></div>
                  <p className="mt-2">Processing...</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}