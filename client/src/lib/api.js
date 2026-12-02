import axios from 'axios'

const apiUrl = new URL(import.meta.env.VITE_API_URL || 'http://localhost:5000/api')
const localHostAlternatives = {
  localhost: '127.0.0.1',
  '127.0.0.1': 'localhost',
}

if (typeof window !== 'undefined'
  && Object.hasOwn(localHostAlternatives, window.location.hostname)
  && Object.hasOwn(localHostAlternatives, apiUrl.hostname)) {
  apiUrl.hostname = window.location.hostname
}

export const api = axios.create({
  baseURL: apiUrl.toString(),
  withCredentials: true,
})
