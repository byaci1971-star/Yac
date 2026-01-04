import axios from 'axios';

const API_URL = process.env.REACT_APP_BACKEND_URL + '/api';

// Documents
export const getDocuments = (category) => {
  const params = category ? { category } : {};
  return axios.get(`${API_URL}/documents`, { params });
};

export const getDocument = (id) => axios.get(`${API_URL}/documents/${id}`);

export const createDocument = (data) => axios.post(`${API_URL}/documents`, data);

export const updateDocument = (id, data) => axios.put(`${API_URL}/documents/${id}`, data);

export const deleteDocument = (id) => axios.delete(`${API_URL}/documents/${id}`);

// Categories
export const getCategories = () => axios.get(`${API_URL}/document-categories`);

export const createCategory = (data) => axios.post(`${API_URL}/document-categories`, data);

export const deleteCategory = (id) => axios.delete(`${API_URL}/document-categories/${id}`);

// AI Assistant
export const getContextSuggestions = () => axios.get(`${API_URL}/ai-assistant/suggestions-context`);

export const getEnhancedSuggestions = () => axios.get(`${API_URL}/ai-assistant/suggestions-enhanced`);

// Dashboard
export const getDashboardStats = () => axios.get(`${API_URL}/dashboard/stats`);

// Users (Admin)
export const getUsers = () => axios.get(`${API_URL}/users`);

export const updateUserRole = (userId, role) => axios.put(`${API_URL}/users/role`, { user_id: userId, role });
