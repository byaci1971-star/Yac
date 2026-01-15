import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../contexts/AuthContext';
import { Card, CardContent } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { ScrollArea } from '../components/ui/scroll-area';
import { Skeleton } from '../components/ui/skeleton';
import {
  Bot,
  Send,
  Paperclip,
  Plus,
  Trash2,
  MessageSquare,
  X,
  FileText,
  File,
  User,
  Sparkles,
  ChevronLeft
} from 'lucide-react';
import { toast } from 'sonner';
import axios from 'axios';

const API_URL = process.env.REACT_APP_BACKEND_URL + '/api';

const MessageBubble = ({ message, isUser }) => (
  <motion.div
    initial={{ opacity: 0, y: 10 }}
    animate={{ opacity: 1, y: 0 }}
    className={`flex gap-3 ${isUser ? 'flex-row-reverse' : ''}`}
  >
    <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
      isUser ? 'bg-primary' : 'bg-violet-500'
    }`}>
      {isUser ? (
        <User className="w-4 h-4 text-primary-foreground" />
      ) : (
        <Bot className="w-4 h-4 text-white" />
      )}
    </div>
    <div className={`max-w-[80%] ${isUser ? 'text-right' : ''}`}>
      <div className={`rounded-2xl px-4 py-3 ${
        isUser 
          ? 'bg-primary text-primary-foreground rounded-tr-sm' 
          : 'bg-muted rounded-tl-sm'
      }`}>
        {message.file_name && (
          <div className={`flex items-center gap-2 mb-2 text-sm ${
            isUser ? 'text-primary-foreground/80' : 'text-muted-foreground'
          }`}>
            <FileText className="w-4 h-4" />
            <span>{message.file_name}</span>
          </div>
        )}
        <p className="text-sm whitespace-pre-wrap">{message.content}</p>
      </div>
      <p className={`text-xs text-muted-foreground mt-1 ${isUser ? 'text-right' : ''}`}>
        {new Date(message.timestamp).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
      </p>
    </div>
  </motion.div>
);

const ConversationItem = ({ conversation, isActive, onClick, onDelete }) => (
  <div
    onClick={onClick}
    className={`group flex items-center gap-3 p-3 rounded-lg cursor-pointer transition-colors ${
      isActive ? 'bg-primary/10 text-primary' : 'hover:bg-muted'
    }`}
  >
    <MessageSquare className="w-4 h-4 shrink-0" />
    <span className="flex-1 truncate text-sm">{conversation.title}</span>
    <Button
      variant="ghost"
      size="icon"
      className="h-6 w-6 opacity-0 group-hover:opacity-100 transition-opacity"
      onClick={(e) => {
        e.stopPropagation();
        onDelete(conversation.id);
      }}
    >
      <Trash2 className="w-3 h-3 text-destructive" />
    </Button>
  </div>
);

export const ChatPage = () => {
  const { user } = useAuth();
  const [conversations, setConversations] = useState([]);
  const [activeConversation, setActiveConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [inputValue, setInputValue] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    fetchConversations();
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const fetchConversations = async () => {
    try {
      const response = await axios.get(`${API_URL}/chat/conversations`);
      setConversations(response.data);
    } catch (error) {
      toast.error('Erreur lors du chargement des conversations');
    } finally {
      setLoading(false);
    }
  };

  const createConversation = async () => {
    try {
      const response = await axios.post(`${API_URL}/chat/conversations`);
      const newConv = response.data;
      setConversations(prev => [newConv, ...prev]);
      setActiveConversation(newConv);
      setMessages([]);
    } catch (error) {
      toast.error('Erreur lors de la création de la conversation');
    }
  };

  const selectConversation = async (conv) => {
    setActiveConversation(conv);
    try {
      const response = await axios.get(`${API_URL}/chat/conversations/${conv.id}`);
      setMessages(response.data.messages || []);
    } catch (error) {
      toast.error('Erreur lors du chargement de la conversation');
    }
  };

  const deleteConversation = async (convId) => {
    try {
      await axios.delete(`${API_URL}/chat/conversations/${convId}`);
      setConversations(prev => prev.filter(c => c.id !== convId));
      if (activeConversation?.id === convId) {
        setActiveConversation(null);
        setMessages([]);
      }
      toast.success('Conversation supprimée');
    } catch (error) {
      toast.error('Erreur lors de la suppression');
    }
  };

  const sendMessage = async (e) => {
    e.preventDefault();
    if (!inputValue.trim() && !selectedFile) return;
    if (!activeConversation) {
      await createConversation();
      return;
    }

    setSending(true);
    const formData = new FormData();
    formData.append('content', inputValue);
    if (selectedFile) {
      formData.append('file', selectedFile);
    }

    // Optimistic update
    const tempUserMessage = {
      role: 'user',
      content: inputValue,
      file_name: selectedFile?.name,
      timestamp: new Date().toISOString()
    };
    setMessages(prev => [...prev, tempUserMessage]);
    setInputValue('');
    setSelectedFile(null);

    try {
      const response = await axios.post(
        `${API_URL}/chat/conversations/${activeConversation.id}/messages`,
        formData,
        { headers: { 'Content-Type': 'multipart/form-data' } }
      );

      // Update messages with actual response
      setMessages(prev => {
        const newMessages = prev.slice(0, -1); // Remove temp message
        return [...newMessages, response.data.user_message, response.data.ai_message];
      });

      // Update conversation title
      if (response.data.conversation_title) {
        setConversations(prev => prev.map(c => 
          c.id === activeConversation.id 
            ? { ...c, title: response.data.conversation_title }
            : c
        ));
        setActiveConversation(prev => ({ ...prev, title: response.data.conversation_title }));
      }
    } catch (error) {
      toast.error('Erreur lors de l\'envoi du message');
      // Rollback optimistic update
      setMessages(prev => prev.slice(0, -1));
    } finally {
      setSending(false);
    }
  };

  const handleFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 10 * 1024 * 1024) {
        toast.error('Le fichier est trop volumineux (max 10 Mo)');
        return;
      }
      setSelectedFile(file);
    }
  };

  return (
    <div className="h-[calc(100vh-8rem)] flex gap-4" data-testid="chat-page">
      {/* Sidebar */}
      <AnimatePresence>
        {sidebarOpen && (
          <motion.div
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: 280, opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            className="shrink-0 overflow-hidden"
          >
            <Card className="h-full flex flex-col">
              <div className="p-4 border-b">
                <Button onClick={createConversation} className="w-full gap-2" data-testid="new-chat-btn">
                  <Plus className="w-4 h-4" />
                  Nouvelle conversation
                </Button>
              </div>
              <ScrollArea className="flex-1 p-2">
                {loading ? (
                  <div className="space-y-2">
                    {[1, 2, 3].map(i => (
                      <Skeleton key={i} className="h-12 w-full" />
                    ))}
                  </div>
                ) : conversations.length > 0 ? (
                  <div className="space-y-1">
                    {conversations.map(conv => (
                      <ConversationItem
                        key={conv.id}
                        conversation={conv}
                        isActive={activeConversation?.id === conv.id}
                        onClick={() => selectConversation(conv)}
                        onDelete={deleteConversation}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8 text-muted-foreground text-sm">
                    Aucune conversation
                  </div>
                )}
              </ScrollArea>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Chat Area */}
      <Card className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="p-4 border-b flex items-center gap-4">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="shrink-0"
          >
            {sidebarOpen ? <ChevronLeft className="w-4 h-4" /> : <MessageSquare className="w-4 h-4" />}
          </Button>
          <div className="flex items-center gap-3 flex-1">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-violet-500 to-purple-600 flex items-center justify-center ai-glow">
              <Bot className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="font-semibold">Assistant IA</h2>
              <p className="text-xs text-muted-foreground">
                {activeConversation ? activeConversation.title : 'Commencez une conversation'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-violet-500" />
            <span className="text-xs text-muted-foreground">GPT-5.2</span>
          </div>
        </div>

        {/* Messages Area */}
        <ScrollArea className="flex-1 p-4">
          {!activeConversation ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-4">
              <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-violet-500 to-purple-600 flex items-center justify-center mb-6 ai-glow">
                <Bot className="w-10 h-10 text-white" />
              </div>
              <h2 className="text-2xl font-bold mb-2">Bonjour, {user?.prenom} !</h2>
              <p className="text-muted-foreground mb-6 max-w-md">
                Je suis votre assistant IA. Posez-moi des questions, envoyez-moi des fichiers à analyser, 
                ou demandez-moi de l'aide pour vos tâches quotidiennes.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-lg">
                <Button
                  variant="outline"
                  className="justify-start gap-2 h-auto py-3 px-4"
                  onClick={createConversation}
                >
                  <MessageSquare className="w-4 h-4 text-primary" />
                  <span className="text-left text-sm">Démarrer une conversation</span>
                </Button>
                <Button
                  variant="outline"
                  className="justify-start gap-2 h-auto py-3 px-4"
                  onClick={createConversation}
                >
                  <FileText className="w-4 h-4 text-emerald-500" />
                  <span className="text-left text-sm">Analyser un document</span>
                </Button>
              </div>
            </div>
          ) : messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-4">
              <Bot className="w-12 h-12 text-muted-foreground mb-4" />
              <p className="text-muted-foreground">
                Envoyez un message pour commencer la conversation
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {messages.map((msg, index) => (
                <MessageBubble
                  key={index}
                  message={msg}
                  isUser={msg.role === 'user'}
                />
              ))}
              {sending && (
                <div className="flex gap-3">
                  <div className="w-8 h-8 rounded-full bg-violet-500 flex items-center justify-center">
                    <Bot className="w-4 h-4 text-white animate-pulse" />
                  </div>
                  <div className="bg-muted rounded-2xl rounded-tl-sm px-4 py-3">
                    <div className="flex gap-1">
                      <span className="w-2 h-2 bg-muted-foreground/50 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                      <span className="w-2 h-2 bg-muted-foreground/50 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                      <span className="w-2 h-2 bg-muted-foreground/50 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                    </div>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>
          )}
        </ScrollArea>

        {/* Input Area */}
        <div className="p-4 border-t">
          {selectedFile && (
            <div className="mb-3 flex items-center gap-2 bg-muted rounded-lg px-3 py-2">
              <File className="w-4 h-4 text-muted-foreground" />
              <span className="text-sm flex-1 truncate">{selectedFile.name}</span>
              <Button
                variant="ghost"
                size="icon"
                className="h-6 w-6"
                onClick={() => setSelectedFile(null)}
              >
                <X className="w-3 h-3" />
              </Button>
            </div>
          )}
          <form onSubmit={sendMessage} className="flex gap-2">
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileSelect}
              className="hidden"
              accept=".txt,.csv,.json,.md,.xml,.html,.css,.js,.py,.pdf,.doc,.docx"
            />
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => fileInputRef.current?.click()}
              disabled={sending}
              data-testid="attach-file-btn"
            >
              <Paperclip className="w-4 h-4" />
            </Button>
            <Input
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="Tapez votre message..."
              disabled={sending}
              className="flex-1"
              data-testid="chat-input"
            />
            <Button
              type="submit"
              disabled={sending || (!inputValue.trim() && !selectedFile)}
              data-testid="send-message-btn"
            >
              <Send className="w-4 h-4" />
            </Button>
          </form>
        </div>
      </Card>
    </div>
  );
};
