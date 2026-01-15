from fastapi import FastAPI, APIRouter, HTTPException, Depends, status, Query, UploadFile, File, Form
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, EmailStr
from typing import List, Optional
import uuid
from datetime import datetime, timezone, timedelta
import jwt
import bcrypt
from emergentintegrations.llm.chat import LlmChat, UserMessage
import base64
import tempfile

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# JWT Config
JWT_SECRET = os.environ.get('JWT_SECRET_KEY', 'default_secret')
JWT_ALGORITHM = os.environ.get('JWT_ALGORITHM', 'HS256')
ACCESS_TOKEN_EXPIRE = int(os.environ.get('ACCESS_TOKEN_EXPIRE_MINUTES', 1440))

# LLM Config
EMERGENT_LLM_KEY = os.environ.get('EMERGENT_LLM_KEY', '')

app = FastAPI(title="Assistant IA Médical API")
api_router = APIRouter(prefix="/api")
security = HTTPBearer()

# Configure logging
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

# ============== MODELS ==============

class UserRole:
    PERSONNEL_SOIGNANT = "Personnel Soignant"
    DIRECTION = "Direction"
    ADMIN = "Admin"

class UserCreate(BaseModel):
    email: EmailStr
    password: str
    nom: str
    prenom: str

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class UserResponse(BaseModel):
    id: str
    email: str
    nom: str
    prenom: str
    role: str
    created_at: str

class UserRoleUpdate(BaseModel):
    user_id: str
    role: str

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse

class DocumentCreate(BaseModel):
    title: str
    content: str
    category: str

class DocumentUpdate(BaseModel):
    title: Optional[str] = None
    content: Optional[str] = None
    category: Optional[str] = None

class DocumentResponse(BaseModel):
    id: str
    title: str
    content: str
    category: str
    created_by: str
    created_at: str
    updated_at: str

class CategoryCreate(BaseModel):
    name: str
    description: Optional[str] = ""

class CategoryResponse(BaseModel):
    id: str
    name: str
    description: str

class SuggestionResponse(BaseModel):
    id: str
    type: str
    content: str
    key_points: Optional[List[str]] = None
    related_documents: Optional[List[str]] = None

# Chat Models
class ChatMessage(BaseModel):
    role: str  # "user" or "assistant"
    content: str
    file_name: Optional[str] = None
    file_type: Optional[str] = None
    timestamp: str

class ChatMessageCreate(BaseModel):
    content: str

class ChatConversation(BaseModel):
    id: str
    user_id: str
    title: str
    messages: List[ChatMessage]
    created_at: str
    updated_at: str

class ChatResponse(BaseModel):
    id: str
    conversation_id: str
    message: ChatMessage
    ai_response: ChatMessage

# ============== AUTH HELPERS ==============

def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')

def verify_password(password: str, hashed: str) -> bool:
    return bcrypt.checkpw(password.encode('utf-8'), hashed.encode('utf-8'))

def create_access_token(data: dict) -> str:
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + timedelta(minutes=ACCESS_TOKEN_EXPIRE)
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, JWT_SECRET, algorithm=JWT_ALGORITHM)

async def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    try:
        payload = jwt.decode(credentials.credentials, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        user_id = payload.get("sub")
        if not user_id:
            raise HTTPException(status_code=401, detail="Token invalide")
        user = await db.users.find_one({"id": user_id}, {"_id": 0})
        if not user:
            raise HTTPException(status_code=401, detail="Utilisateur non trouvé")
        return user
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expiré")
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Token invalide")

async def require_admin(user: dict = Depends(get_current_user)):
    if user.get("role") != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="Accès réservé aux administrateurs")
    return user

# ============== AUTH ROUTES ==============

@api_router.post("/auth/register", response_model=TokenResponse)
async def register(user_data: UserCreate):
    existing = await db.users.find_one({"email": user_data.email})
    if existing:
        raise HTTPException(status_code=400, detail="Cet email est déjà utilisé")
    
    user_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    
    # First user is admin
    user_count = await db.users.count_documents({})
    role = UserRole.ADMIN if user_count == 0 else UserRole.PERSONNEL_SOIGNANT
    
    user_doc = {
        "id": user_id,
        "email": user_data.email,
        "password": hash_password(user_data.password),
        "nom": user_data.nom,
        "prenom": user_data.prenom,
        "role": role,
        "created_at": now
    }
    await db.users.insert_one(user_doc)
    
    token = create_access_token({"sub": user_id})
    user_response = UserResponse(
        id=user_id, email=user_data.email, nom=user_data.nom,
        prenom=user_data.prenom, role=role, created_at=now
    )
    return TokenResponse(access_token=token, user=user_response)

@api_router.post("/auth/login", response_model=TokenResponse)
async def login(credentials: UserLogin):
    user = await db.users.find_one({"email": credentials.email}, {"_id": 0})
    if not user or not verify_password(credentials.password, user["password"]):
        raise HTTPException(status_code=401, detail="Email ou mot de passe incorrect")
    
    token = create_access_token({"sub": user["id"]})
    user_response = UserResponse(
        id=user["id"], email=user["email"], nom=user["nom"],
        prenom=user["prenom"], role=user["role"], created_at=user["created_at"]
    )
    return TokenResponse(access_token=token, user=user_response)

@api_router.get("/auth/me", response_model=UserResponse)
async def get_me(user: dict = Depends(get_current_user)):
    return UserResponse(
        id=user["id"], email=user["email"], nom=user["nom"],
        prenom=user["prenom"], role=user["role"], created_at=user["created_at"]
    )

# ============== USER MANAGEMENT (Admin) ==============

@api_router.get("/users", response_model=List[UserResponse])
async def list_users(admin: dict = Depends(require_admin)):
    users = await db.users.find({}, {"_id": 0, "password": 0}).to_list(1000)
    return [UserResponse(**u) for u in users]

@api_router.put("/users/role")
async def update_user_role(data: UserRoleUpdate, admin: dict = Depends(require_admin)):
    if data.role not in [UserRole.PERSONNEL_SOIGNANT, UserRole.DIRECTION, UserRole.ADMIN]:
        raise HTTPException(status_code=400, detail="Rôle invalide")
    
    result = await db.users.update_one({"id": data.user_id}, {"$set": {"role": data.role}})
    if result.modified_count == 0:
        raise HTTPException(status_code=404, detail="Utilisateur non trouvé")
    return {"message": "Rôle mis à jour"}

# ============== CATEGORIES ==============

@api_router.get("/document-categories", response_model=List[CategoryResponse])
async def get_categories(user: dict = Depends(get_current_user)):
    categories = await db.categories.find({}, {"_id": 0}).to_list(100)
    return [CategoryResponse(**c) for c in categories]

@api_router.post("/document-categories", response_model=CategoryResponse)
async def create_category(data: CategoryCreate, user: dict = Depends(get_current_user)):
    existing = await db.categories.find_one({"name": data.name})
    if existing:
        raise HTTPException(status_code=400, detail="Cette catégorie existe déjà")
    
    cat_id = str(uuid.uuid4())
    cat_doc = {"id": cat_id, "name": data.name, "description": data.description or ""}
    await db.categories.insert_one(cat_doc)
    return CategoryResponse(**cat_doc)

@api_router.delete("/document-categories/{category_id}")
async def delete_category(category_id: str, admin: dict = Depends(require_admin)):
    result = await db.categories.delete_one({"id": category_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Catégorie non trouvée")
    return {"message": "Catégorie supprimée"}

# ============== DOCUMENTS ==============

@api_router.get("/documents", response_model=List[DocumentResponse])
async def get_documents(
    category: Optional[str] = Query(None),
    user: dict = Depends(get_current_user)
):
    query = {}
    if category:
        query["category"] = category
    
    docs = await db.documents.find(query, {"_id": 0}).sort("created_at", -1).to_list(1000)
    return [DocumentResponse(**d) for d in docs]

@api_router.get("/documents/{doc_id}", response_model=DocumentResponse)
async def get_document(doc_id: str, user: dict = Depends(get_current_user)):
    doc = await db.documents.find_one({"id": doc_id}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Document non trouvé")
    return DocumentResponse(**doc)

@api_router.post("/documents", response_model=DocumentResponse)
async def create_document(data: DocumentCreate, user: dict = Depends(get_current_user)):
    doc_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    
    # Auto-create category if not exists
    existing_cat = await db.categories.find_one({"name": data.category})
    if not existing_cat:
        await db.categories.insert_one({
            "id": str(uuid.uuid4()),
            "name": data.category,
            "description": ""
        })
    
    doc = {
        "id": doc_id,
        "title": data.title,
        "content": data.content,
        "category": data.category,
        "created_by": user["id"],
        "created_at": now,
        "updated_at": now
    }
    await db.documents.insert_one(doc)
    return DocumentResponse(**doc)

@api_router.put("/documents/{doc_id}", response_model=DocumentResponse)
async def update_document(doc_id: str, data: DocumentUpdate, user: dict = Depends(get_current_user)):
    existing = await db.documents.find_one({"id": doc_id}, {"_id": 0})
    if not existing:
        raise HTTPException(status_code=404, detail="Document non trouvé")
    
    update_data = {"updated_at": datetime.now(timezone.utc).isoformat()}
    if data.title:
        update_data["title"] = data.title
    if data.content:
        update_data["content"] = data.content
    if data.category:
        update_data["category"] = data.category
        # Auto-create category
        existing_cat = await db.categories.find_one({"name": data.category})
        if not existing_cat:
            await db.categories.insert_one({
                "id": str(uuid.uuid4()),
                "name": data.category,
                "description": ""
            })
    
    await db.documents.update_one({"id": doc_id}, {"$set": update_data})
    updated = await db.documents.find_one({"id": doc_id}, {"_id": 0})
    return DocumentResponse(**updated)

@api_router.delete("/documents/{doc_id}")
async def delete_document(doc_id: str, user: dict = Depends(get_current_user)):
    result = await db.documents.delete_one({"id": doc_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Document non trouvé")
    return {"message": "Document supprimé"}

# ============== AI ASSISTANT ==============

async def generate_ai_suggestion(prompt: str, session_id: str) -> str:
    """Generate AI suggestion using GPT-5.2"""
    try:
        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=session_id,
            system_message="Tu es un assistant IA spécialisé dans le domaine médical et administratif. Tu fournis des suggestions claires, précises et utiles en français. Sois concis mais complet."
        ).with_model("openai", "gpt-5.2")
        
        user_message = UserMessage(text=prompt)
        response = await chat.send_message(user_message)
        return response
    except Exception as e:
        logger.error(f"AI generation error: {e}")
        return "Suggestion non disponible pour le moment."

@api_router.get("/ai-assistant/suggestions-context", response_model=List[SuggestionResponse])
async def get_context_suggestions(user: dict = Depends(get_current_user)):
    """Get contextual suggestions based on recent documents, filtered by role"""
    role = user.get("role", UserRole.PERSONNEL_SOIGNANT)
    
    # Get 3 most recent documents
    recent_docs = await db.documents.find({}, {"_id": 0}).sort("created_at", -1).limit(3).to_list(3)
    
    suggestions = []
    
    if recent_docs:
        doc_summaries = "\n".join([f"- {d['title']}: {d['content'][:200]}..." for d in recent_docs])
        
        if role == UserRole.DIRECTION:
            prompt = f"""En tant qu'assistant pour la Direction, analyse ces documents récents et propose 2-3 suggestions stratégiques:
{doc_summaries}

Concentre-toi sur: gestion, optimisation, indicateurs de performance, conformité."""
        else:
            prompt = f"""En tant qu'assistant pour le Personnel Soignant, analyse ces documents récents et propose 2-3 suggestions pratiques:
{doc_summaries}

Concentre-toi sur: protocoles de soins, bonnes pratiques, rappels importants."""
        
        ai_response = await generate_ai_suggestion(prompt, f"context_{user['id']}_{datetime.now().timestamp()}")
        
        suggestions.append(SuggestionResponse(
            id=str(uuid.uuid4()),
            type="contextual",
            content=ai_response,
            related_documents=[d["id"] for d in recent_docs]
        ))
    else:
        # Default suggestions when no documents
        if role == UserRole.DIRECTION:
            default_content = "Bienvenue ! Commencez par ajouter des documents pour recevoir des suggestions personnalisées liées à la gestion et la stratégie."
        else:
            default_content = "Bienvenue ! Ajoutez des documents médicaux pour recevoir des suggestions sur les protocoles et bonnes pratiques."
        
        suggestions.append(SuggestionResponse(
            id=str(uuid.uuid4()),
            type="default",
            content=default_content
        ))
    
    return suggestions

@api_router.get("/ai-assistant/suggestions-enhanced", response_model=List[SuggestionResponse])
async def get_enhanced_suggestions(user: dict = Depends(get_current_user)):
    """Get enhanced suggestions with key points and summaries, filtered by role"""
    role = user.get("role", UserRole.PERSONNEL_SOIGNANT)
    
    # Get recent documents
    recent_docs = await db.documents.find({}, {"_id": 0}).sort("created_at", -1).limit(5).to_list(5)
    
    suggestions = []
    
    if recent_docs:
        doc_content = "\n\n".join([f"Document: {d['title']}\nCatégorie: {d['category']}\nContenu: {d['content']}" for d in recent_docs])
        
        if role == UserRole.DIRECTION:
            prompt = f"""En tant qu'assistant avancé pour la Direction, analyse ces documents et fournis:
1. Un résumé exécutif (2-3 phrases)
2. 3-5 points clés stratégiques
3. Des recommandations d'action

Documents:
{doc_content}

Réponds en JSON avec cette structure:
{{"summary": "...", "key_points": ["point1", "point2", ...], "recommendations": "..."}}"""
        else:
            prompt = f"""En tant qu'assistant avancé pour le Personnel Soignant, analyse ces documents et fournis:
1. Un résumé pratique (2-3 phrases)
2. 3-5 points clés pour les soins
3. Des rappels importants

Documents:
{doc_content}

Réponds en JSON avec cette structure:
{{"summary": "...", "key_points": ["point1", "point2", ...], "recommendations": "..."}}"""
        
        ai_response = await generate_ai_suggestion(prompt, f"enhanced_{user['id']}_{datetime.now().timestamp()}")
        
        # Parse AI response for key points
        key_points = []
        try:
            import json
            # Try to extract JSON from response
            if "{" in ai_response and "}" in ai_response:
                json_start = ai_response.index("{")
                json_end = ai_response.rindex("}") + 1
                parsed = json.loads(ai_response[json_start:json_end])
                key_points = parsed.get("key_points", [])
                content = f"{parsed.get('summary', '')}\n\nRecommandations: {parsed.get('recommendations', '')}"
            else:
                content = ai_response
        except:
            content = ai_response
        
        suggestions.append(SuggestionResponse(
            id=str(uuid.uuid4()),
            type="enhanced",
            content=content,
            key_points=key_points if key_points else None,
            related_documents=[d["id"] for d in recent_docs]
        ))
    else:
        default_key_points = [
            "Ajoutez des documents pour activer l'analyse IA",
            "Les suggestions seront adaptées à votre rôle",
            "L'IA analysera le contenu pour extraire les points clés"
        ]
        suggestions.append(SuggestionResponse(
            id=str(uuid.uuid4()),
            type="default",
            content="Aucun document disponible. Créez des documents pour recevoir des analyses avancées avec points clés et résumés.",
            key_points=default_key_points
        ))
    
    return suggestions

# ============== DASHBOARD STATS ==============

@api_router.get("/dashboard/stats")
async def get_dashboard_stats(user: dict = Depends(get_current_user)):
    """Get dashboard statistics"""
    doc_count = await db.documents.count_documents({})
    cat_count = await db.categories.count_documents({})
    user_count = await db.users.count_documents({})
    
    # Recent documents
    recent_docs = await db.documents.find({}, {"_id": 0}).sort("created_at", -1).limit(5).to_list(5)
    
    # Documents by category
    pipeline = [
        {"$group": {"_id": "$category", "count": {"$sum": 1}}},
        {"$sort": {"count": -1}},
        {"$limit": 5}
    ]
    docs_by_category = await db.documents.aggregate(pipeline).to_list(5)
    
    return {
        "total_documents": doc_count,
        "total_categories": cat_count,
        "total_users": user_count,
        "recent_documents": [DocumentResponse(**d) for d in recent_docs],
        "documents_by_category": [{"category": item["_id"], "count": item["count"]} for item in docs_by_category]
    }

# ============== HEALTH CHECK ==============

@api_router.get("/")
async def root():
    return {"message": "Assistant IA Médical API", "status": "running"}

@api_router.get("/health")
async def health():
    return {"status": "healthy", "timestamp": datetime.now(timezone.utc).isoformat()}

# Include router
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("startup")
async def startup():
    # Create indexes
    await db.users.create_index("email", unique=True)
    await db.users.create_index("id", unique=True)
    await db.documents.create_index("id", unique=True)
    await db.documents.create_index("category")
    await db.categories.create_index("id", unique=True)
    await db.categories.create_index("name", unique=True)
    
    # Seed default categories
    default_cats = [
        {"id": str(uuid.uuid4()), "name": "Protocoles", "description": "Protocoles médicaux et procédures"},
        {"id": str(uuid.uuid4()), "name": "Administratif", "description": "Documents administratifs"},
        {"id": str(uuid.uuid4()), "name": "Formation", "description": "Supports de formation"},
        {"id": str(uuid.uuid4()), "name": "Réglementation", "description": "Textes réglementaires et conformité"},
    ]
    for cat in default_cats:
        try:
            await db.categories.insert_one(cat)
        except:
            pass  # Category already exists
    
    logger.info("Application started successfully")

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
