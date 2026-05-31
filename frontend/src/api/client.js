import axios from 'axios'
import { API_BASE } from '../utils/constants'

const client = axios.create({
  baseURL: API_BASE,
  timeout: 10000,
})

export const fetchRegions = (fuelType = 'ai92') =>
  client.get('/regions', { params: { fuel_type: fuelType } }).then(r => r.data)

export const fetchRegion = (regionId, fuelType = 'ai92') =>
  client.get(`/regions/${regionId}`, { params: { fuel_type: fuelType } }).then(r => r.data)

export const fetchForecastAll = (fuelType = 'ai92') =>
  client.get('/forecast/regions', { params: { fuelType } }).then(r => r.data)

export const simulateForecastAll = (payload) =>
  client.post('/forecast/regions/simulate', payload).then(r => r.data)

export const fetchForecastRegion = (regionId, fuelType = 'ai92') =>
  client.get(`/forecast/${regionId}`, { params: { fuel_type: fuelType } }).then(r => r.data)

export const fetchAlerts = (fuelType = 'ai92') =>
  client.get('/alerts', { params: { fuel_type: fuelType } }).then(r => r.data)

export const fetchDashboardSummary = (fuelType = 'ai92') =>
  client.get('/dashboard/summary', { params: { fuel_type: fuelType } }).then(r => r.data)

export const calculateScenario = (fromRegion, toRegion, volume) =>
  client.post('/scenarios/calculate', { from_region: fromRegion, to_region: toRegion, volume }).then(r => r.data)

export const suggestScenarios = (regionId, fuelType = 'ai92', volume = null) => {
  const params = { fuel_type: fuelType }
  if (volume) params.volume = volume
  return client.get(`/scenarios/suggest/${regionId}`, { params }).then(r => r.data)
}

export const fetchAiRecommendation = (regionId, model = 'llama3.2', fuelType = 'ai92') =>
  client.post('/ai/recommend', { region_id: regionId, fuel_type: fuelType, model }, { timeout: 120000 }).then(r => r.data)

export const saveRecommendation = (regionId, recommendation, model) =>
  client.post('/ai/recommendations', { region_id: regionId, recommendation, model }).then(r => r.data)

export const fetchSavedRecommendations = () =>
  client.get('/ai/recommendations').then(r => r.data)

export const approveRecommendation = (recId) =>
  client.patch(`/ai/recommendations/${recId}/approve`).then(r => r.data)

export default client
