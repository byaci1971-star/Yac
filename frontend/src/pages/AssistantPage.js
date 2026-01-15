import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../contexts/AuthContext';
import { getContextSuggestions, getEnhancedSuggestions } from '../services/api';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { Skeleton } from '../components/ui/skeleton';
import {
  Bot,
  RefreshCw,
  Sparkles,
  FileText,
  CheckCircle,
  Lightbulb,
  Brain,
  Zap,
  MessageSquarePlus,
  ArrowRight
} from 'lucide-react';
import { toast } from 'sonner';

const SuggestionCard = ({ suggestion, index }) => (
  <motion.div
    initial={{ opacity: 0, y: 20 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ delay: index * 0.1 }}
  >
    <Card className="overflow-hidden hover:shadow-md transition-shadow">
      <CardContent className="p-6">
        <div className="flex items-start gap-4">
          <div className="w-10 h-10 rounded-xl bg-violet-500/10 flex items-center justify-center shrink-0 ai-glow">
            <Sparkles className="w-5 h-5 text-violet-500" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-2">
              <Badge variant="secondary" className="capitalize">
                {suggestion.type === 'enhanced' ? 'Analyse avancée' : 
                 suggestion.type === 'contextual' ? 'Contextuelle' : 'Suggestion'}
              </Badge>
            </div>
            <p className="text-sm text-foreground whitespace-pre-wrap leading-relaxed">
              {suggestion.content}
            </p>
            
            {suggestion.key_points && suggestion.key_points.length > 0 && (
              <div className="mt-4 space-y-2">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                  Points clés
                </p>
                <ul className="space-y-2">
                  {suggestion.key_points.map((point, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm">
                      <CheckCircle className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {suggestion.related_documents && suggestion.related_documents.length > 0 && (
              <div className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
                <FileText className="w-3 h-3" />
                <span>Basé sur {suggestion.related_documents.length} document(s)</span>
              </div>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  </motion.div>
);

export const AssistantPage = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('context');
  const [contextSuggestions, setContextSuggestions] = useState([]);
  const [enhancedSuggestions, setEnhancedSuggestions] = useState([]);
  const [loading, setLoading] = useState({ context: true, enhanced: true });
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    fetchSuggestions();
  }, []);

  const fetchSuggestions = async () => {
    setLoading({ context: true, enhanced: true });
    
    try {
      const [contextRes, enhancedRes] = await Promise.all([
        getContextSuggestions(),
        getEnhancedSuggestions()
      ]);
      setContextSuggestions(contextRes.data);
      setEnhancedSuggestions(enhancedRes.data);
    } catch (error) {
      toast.error('Erreur lors du chargement des suggestions');
    } finally {
      setLoading({ context: false, enhanced: false });
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await fetchSuggestions();
    setRefreshing(false);
    toast.success('Suggestions actualisées');
  };

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.1
      }
    }
  };

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="visible"
      className="space-y-8"
      data-testid="assistant-page"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-violet-500 to-purple-600 flex items-center justify-center shadow-lg ai-glow">
            <Bot className="w-7 h-7 text-white" />
          </div>
          <div>
            <h1 className="text-3xl font-bold">Suggestions IA</h1>
            <p className="text-muted-foreground">
              Suggestions personnalisées pour {user?.role}
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button
            onClick={handleRefresh}
            disabled={refreshing}
            variant="outline"
            className="gap-2"
            data-testid="refresh-suggestions-btn"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            Rafraîchir
          </Button>
          <Button asChild className="gap-2" data-testid="launch-assistant-btn">
            <Link to="/chat">
              <MessageSquarePlus className="w-4 h-4" />
              Lancer l'assistant
              <ArrowRight className="w-4 h-4" />
            </Link>
          </Button>
        </div>
      </div>

      {/* Role Info Card */}
      <Card className="border-primary/20 bg-primary/5">
        <CardContent className="p-4 flex items-center gap-4">
          <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
            <Brain className="w-5 h-5 text-primary" />
          </div>
          <div>
            <p className="font-medium">Mode {user?.role}</p>
            <p className="text-sm text-muted-foreground">
              Les suggestions sont adaptées à votre rôle et aux documents récents
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <TabsList className="grid w-full max-w-md grid-cols-2">
          <TabsTrigger value="context" className="gap-2" data-testid="tab-context">
            <Lightbulb className="w-4 h-4" />
            Suggestions contextuelles
          </TabsTrigger>
          <TabsTrigger value="enhanced" className="gap-2" data-testid="tab-enhanced">
            <Zap className="w-4 h-4" />
            Analyse avancée
          </TabsTrigger>
        </TabsList>

        <TabsContent value="context" className="space-y-4">
          <AnimatePresence mode="wait">
            {loading.context ? (
              <div className="space-y-4">
                {[1, 2].map((i) => (
                  <Card key={i}>
                    <CardContent className="p-6">
                      <div className="flex gap-4">
                        <Skeleton className="h-10 w-10 rounded-xl" />
                        <div className="flex-1 space-y-3">
                          <Skeleton className="h-4 w-24" />
                          <Skeleton className="h-4 w-full" />
                          <Skeleton className="h-4 w-3/4" />
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : contextSuggestions.length > 0 ? (
              <div className="space-y-4">
                {contextSuggestions.map((suggestion, index) => (
                  <SuggestionCard key={suggestion.id} suggestion={suggestion} index={index} />
                ))}
              </div>
            ) : (
              <Card>
                <CardContent className="p-12 text-center">
                  <Lightbulb className="w-12 h-12 mx-auto mb-4 text-muted-foreground opacity-50" />
                  <h3 className="font-semibold mb-2">Aucune suggestion contextuelle</h3>
                  <p className="text-sm text-muted-foreground">
                    Ajoutez des documents pour recevoir des suggestions basées sur votre contexte
                  </p>
                </CardContent>
              </Card>
            )}
          </AnimatePresence>
        </TabsContent>

        <TabsContent value="enhanced" className="space-y-4">
          <AnimatePresence mode="wait">
            {loading.enhanced ? (
              <div className="space-y-4">
                {[1, 2].map((i) => (
                  <Card key={i}>
                    <CardContent className="p-6">
                      <div className="flex gap-4">
                        <Skeleton className="h-10 w-10 rounded-xl" />
                        <div className="flex-1 space-y-3">
                          <Skeleton className="h-4 w-24" />
                          <Skeleton className="h-4 w-full" />
                          <Skeleton className="h-4 w-3/4" />
                          <div className="space-y-2 pt-2">
                            <Skeleton className="h-3 w-full" />
                            <Skeleton className="h-3 w-5/6" />
                            <Skeleton className="h-3 w-4/6" />
                          </div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : enhancedSuggestions.length > 0 ? (
              <div className="space-y-4">
                {enhancedSuggestions.map((suggestion, index) => (
                  <SuggestionCard key={suggestion.id} suggestion={suggestion} index={index} />
                ))}
              </div>
            ) : (
              <Card>
                <CardContent className="p-12 text-center">
                  <Zap className="w-12 h-12 mx-auto mb-4 text-muted-foreground opacity-50" />
                  <h3 className="font-semibold mb-2">Aucune analyse avancée</h3>
                  <p className="text-sm text-muted-foreground">
                    Créez des documents pour obtenir des analyses avec points clés et résumés
                  </p>
                </CardContent>
              </Card>
            )}
          </AnimatePresence>
        </TabsContent>
      </Tabs>

      {/* Tips Card */}
      <Card className="border-amber-500/20 bg-amber-500/5">
        <CardContent className="p-4">
          <div className="flex items-start gap-3">
            <Lightbulb className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
            <div>
              <p className="font-medium text-amber-900 dark:text-amber-100">Conseil</p>
              <p className="text-sm text-amber-800 dark:text-amber-200">
                Plus vous ajoutez de documents, plus les suggestions IA seront précises et pertinentes.
                L'assistant analyse automatiquement les 3 à 5 derniers documents pour générer des recommandations.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
};
