import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useAuth } from '../contexts/AuthContext';
import { getDashboardStats } from '../services/api';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { Skeleton } from '../components/ui/skeleton';
import {
  FileText,
  FolderOpen,
  Users,
  Bot,
  ArrowRight,
  TrendingUp,
  Clock
} from 'lucide-react';
import { toast } from 'sonner';

const StatCard = ({ title, value, icon: Icon, color, loading }) => (
  <Card className="overflow-hidden">
    <CardContent className="p-6">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-medium text-muted-foreground">{title}</p>
          {loading ? (
            <Skeleton className="h-8 w-16 mt-1" />
          ) : (
            <p className="text-3xl font-bold mt-1">{value}</p>
          )}
        </div>
        <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${color}`}>
          <Icon className="w-6 h-6 text-white" />
        </div>
      </div>
    </CardContent>
  </Card>
);

export const DashboardPage = () => {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchStats();
  }, []);

  const fetchStats = async () => {
    try {
      const response = await getDashboardStats();
      setStats(response.data);
    } catch (error) {
      toast.error('Erreur lors du chargement des statistiques');
    } finally {
      setLoading(false);
    }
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

  const itemVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: { opacity: 1, y: 0 }
  };

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="visible"
      className="space-y-8"
      data-testid="dashboard-page"
    >
      {/* Header */}
      <motion.div variants={itemVariants} className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">
            Bonjour, {user?.prenom} !
          </h1>
          <p className="text-muted-foreground mt-1">
            Voici un aperçu de votre espace de travail
          </p>
        </div>
        <Button asChild data-testid="go-to-assistant-btn">
          <Link to="/assistant" className="gap-2">
            <Bot className="w-4 h-4" />
            Assistant IA
            <ArrowRight className="w-4 h-4" />
          </Link>
        </Button>
      </motion.div>

      {/* Stats Grid */}
      <motion.div variants={itemVariants} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Documents"
          value={stats?.total_documents || 0}
          icon={FileText}
          color="bg-blue-500"
          loading={loading}
        />
        <StatCard
          title="Catégories"
          value={stats?.total_categories || 0}
          icon={FolderOpen}
          color="bg-emerald-500"
          loading={loading}
        />
        <StatCard
          title="Utilisateurs"
          value={stats?.total_users || 0}
          icon={Users}
          color="bg-violet-500"
          loading={loading}
        />
        <StatCard
          title="Suggestions IA"
          value="Actif"
          icon={Bot}
          color="bg-teal-500"
          loading={false}
        />
      </motion.div>

      {/* Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Documents */}
        <motion.div variants={itemVariants}>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-4">
              <CardTitle className="text-lg font-semibold flex items-center gap-2">
                <Clock className="w-5 h-5 text-muted-foreground" />
                Documents récents
              </CardTitle>
              <Button variant="ghost" size="sm" asChild>
                <Link to="/documents">Voir tout</Link>
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              {loading ? (
                [...Array(3)].map((_, i) => (
                  <div key={i} className="flex items-center gap-4">
                    <Skeleton className="h-10 w-10 rounded-lg" />
                    <div className="flex-1 space-y-2">
                      <Skeleton className="h-4 w-3/4" />
                      <Skeleton className="h-3 w-1/2" />
                    </div>
                  </div>
                ))
              ) : stats?.recent_documents?.length > 0 ? (
                stats.recent_documents.map((doc, index) => (
                  <div
                    key={doc.id}
                    className="flex items-center gap-4 p-3 rounded-lg hover:bg-accent/50 transition-colors"
                  >
                    <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                      <FileText className="w-5 h-5 text-primary" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium truncate">{doc.title}</p>
                      <p className="text-sm text-muted-foreground truncate">
                        {doc.category}
                      </p>
                    </div>
                    <Badge variant="secondary" className="shrink-0">
                      {new Date(doc.created_at).toLocaleDateString('fr-FR')}
                    </Badge>
                  </div>
                ))
              ) : (
                <div className="text-center py-8 text-muted-foreground">
                  <FileText className="w-12 h-12 mx-auto mb-3 opacity-50" />
                  <p>Aucun document récent</p>
                  <Button variant="link" asChild className="mt-2">
                    <Link to="/documents">Créer un document</Link>
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </motion.div>

        {/* Documents by Category */}
        <motion.div variants={itemVariants}>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-4">
              <CardTitle className="text-lg font-semibold flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-muted-foreground" />
                Documents par catégorie
              </CardTitle>
              <Button variant="ghost" size="sm" asChild>
                <Link to="/categories">Gérer</Link>
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              {loading ? (
                [...Array(4)].map((_, i) => (
                  <div key={i} className="flex items-center gap-4">
                    <Skeleton className="h-4 flex-1" />
                    <Skeleton className="h-6 w-12 rounded-full" />
                  </div>
                ))
              ) : stats?.documents_by_category?.length > 0 ? (
                stats.documents_by_category.map((item, index) => {
                  const maxCount = Math.max(...stats.documents_by_category.map(c => c.count));
                  const percentage = (item.count / maxCount) * 100;
                  return (
                    <div key={item.category} className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium">{item.category}</span>
                        <Badge variant="outline">{item.count}</Badge>
                      </div>
                      <div className="h-2 bg-muted rounded-full overflow-hidden">
                        <motion.div
                          className="h-full bg-primary rounded-full"
                          initial={{ width: 0 }}
                          animate={{ width: `${percentage}%` }}
                          transition={{ duration: 0.5, delay: index * 0.1 }}
                        />
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="text-center py-8 text-muted-foreground">
                  <FolderOpen className="w-12 h-12 mx-auto mb-3 opacity-50" />
                  <p>Aucune catégorie</p>
                  <Button variant="link" asChild className="mt-2">
                    <Link to="/categories">Créer une catégorie</Link>
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </motion.div>
      </div>

      {/* Quick Actions */}
      <motion.div variants={itemVariants}>
        <Card className="bg-gradient-to-r from-primary/10 via-primary/5 to-transparent border-primary/20">
          <CardContent className="p-6">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-primary flex items-center justify-center ai-glow">
                  <Bot className="w-6 h-6 text-primary-foreground" />
                </div>
                <div>
                  <h3 className="font-semibold">Assistant IA prêt</h3>
                  <p className="text-sm text-muted-foreground">
                    Obtenez des suggestions personnalisées basées sur vos documents
                  </p>
                </div>
              </div>
              <Button asChild>
                <Link to="/assistant" className="gap-2">
                  Lancer l'assistant
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </motion.div>
    </motion.div>
  );
};
