import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react'
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet'
import L from 'leaflet'
import { Link, useSearchParams } from 'react-router-dom'
import { api } from '../lib/api'
import { getTenderProvenance } from '../lib/tenderProvenance'
import 'leaflet/dist/leaflet.css'

const defaultCenter = [22.9, 79.1]

function markerIcon(selected = false) {
  return L.divIcon({
    className: `tender-map-marker${selected ? ' tender-map-marker-selected' : ''}`,
    html: '<span></span>',
    iconSize: selected ? [32, 32] : [24, 24],
    iconAnchor: selected ? [16, 16] : [12, 12],
  })
}

function validIndiaCoordinate(latitude, longitude) {
  return Number.isFinite(latitude) && Number.isFinite(longitude)
    && latitude >= 6 && latitude <= 38
    && longitude >= 68 && longitude <= 98
}

function tenderPosition(tender, geocodes) {
  const coordinates = tender.location?.coordinates
  const latitude = Number(coordinates?.latitude)
  const longitude = Number(coordinates?.longitude)
  if (validIndiaCoordinate(latitude, longitude)) return [latitude, longitude]

  const key = locationKey(tender)
  const match = geocodes[key]
  if (match?.matched && validIndiaCoordinate(Number(match.latitude), Number(match.longitude))) {
    return [Number(match.latitude), Number(match.longitude)]
  }
  return null
}

function locationKey(tender) {
  const district = tender.location?.district?.trim()
  const state = tender.location?.state?.trim()
  return district && state ? `${district.toLocaleLowerCase('en-IN')}|${state.toLocaleLowerCase('en-IN')}` : ''
}

function formatCurrency(value) {
  if (value == null) return 'Not provided'
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value)
}

function MapViewport({ markers, selectedId, resetToken }) {
  const map = useMap()
  const lastView = useRef('')
  useEffect(() => {
    const selected = markers.find(({ tender }) => tender._id === selectedId)
    const viewKey = selected ? `selected:${selectedId}` : `reset:${resetToken}:${markers.map(({ tender }) => tender._id).join(',')}`
    if (lastView.current === viewKey) return
    lastView.current = viewKey

    if (selected) {
      map.flyTo(selected.position, 15, { duration: 1.2 })
    } else if (markers.length === 1) {
      map.flyTo(markers[0].position, 12, { duration: 1.2 })
    } else if (markers.length > 1) {
      map.fitBounds(markers.map(({ position }) => position), { padding: [32, 32], maxZoom: 11 })
    } else {
      map.setView(defaultCenter, 5)
    }
  }, [map, markers, selectedId, resetToken])
  return null
}

export function TenderMap() {
  const [searchParams] = useSearchParams()
  const requestedTenderId = searchParams.get('tenderId')
  const [tenders, setTenders] = useState([])
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 })
  const [selectedId, setSelectedId] = useState(null)
  const [geocodes, setGeocodes] = useState({})
  const [loading, setLoading] = useState(true)
  const [mapConfiguration, setMapConfiguration] = useState(null)
  const [resetToken, setResetToken] = useState(0)
  const [error, setError] = useState('')
  const markerRefs = useRef({})
  const loadedRequestedTender = useRef('')

  const locateTender = useCallback(async (tender) => {
    setError('')
    setSelectedId(tender._id)
    if (tenderPosition(tender, geocodes)) return

    const district = tender.location?.district?.trim()
    const state = tender.location?.state?.trim()
    if (!district || !state) {
      setError('Location unavailable for this tender.')
      return
    }
    try {
      const { data } = await api.get('/geocode/district', { params: { district, state } })
      setGeocodes((current) => ({ ...current, [locationKey(tender)]: data.data }))
    } catch (requestError) {
      setError(requestError.response?.data?.message || `Unable to locate ${district}, ${state}.`)
    }
  }, [geocodes])

  useEffect(() => {
    let active = true
    api.get('/geocode/config')
      .then(({ data }) => active && setMapConfiguration(data.data))
      .catch((requestError) => active && setError(requestError.response?.data?.message || 'Unable to load map provider settings.'))
    return () => { active = false }
  }, [])

  useEffect(() => {
    let active = true
    api.get('/tenders', { params: { limit: 100, page: pagination.page, sort: 'createdAt' } })
      .then(({ data }) => {
        if (!active) return
        setTenders((current) => {
          const requestedTender = current.find((tender) => tender._id === requestedTenderId)
          return requestedTender && !data.data.some((tender) => tender._id === requestedTenderId)
            ? [...data.data, requestedTender]
            : data.data
        })
        setPagination(data.pagination)
        setSelectedId(requestedTenderId || null)
        setResetToken((value) => value + 1)
      })
      .catch((requestError) => active && setError(requestError.response?.data?.message || 'Unable to load tender locations.'))
      .finally(() => active && setLoading(false))
    return () => { active = false }
  }, [pagination.page, requestedTenderId])

  useEffect(() => {
    if (!requestedTenderId || loadedRequestedTender.current === requestedTenderId) return
    loadedRequestedTender.current = requestedTenderId
    let active = true
    api.get(`/tenders/${encodeURIComponent(requestedTenderId)}`)
      .then(({ data }) => {
        if (!active) return
        setTenders((current) => current.some((tender) => tender._id === requestedTenderId)
          ? current
          : [...current, data.data])
        locateTender(data.data)
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || 'Unable to load the selected tender location.')
      })
    return () => { active = false }
  }, [requestedTenderId, locateTender])

  const markers = useMemo(() => tenders
    .map((tender) => {
      const position = tenderPosition(tender, geocodes)
      return position ? { tender, position } : null
    })
    .filter(Boolean),
  [tenders, geocodes])

  useEffect(() => {
    if (selectedId && markerRefs.current[selectedId]) {
      markerRefs.current[selectedId].openPopup()
    }
  }, [selectedId, markers])

  function resetMap() {
    setSelectedId(null)
    setResetToken((value) => value + 1)
  }

  function changePage(page) {
    setLoading(true)
    setPagination((current) => ({ ...current, page }))
  }

  return (
    <main className="feature-page map-page">
      <header className="page-heading">
        <div><p className="eyebrow">Explore by location</p><h1>Tender map</h1><p>Select a tender to zoom to its verified city or district centroid.</p></div>
        <span className="catalog-count"><strong>{pagination.total.toLocaleString('en-IN')}</strong><span>catalog records</span></span>
      </header>
      {error && <div className="page-alert" role="alert">{error}</div>}
      {loading && <div className="dashboard-loading">Loading tender locations…</div>}
      {!loading && tenders.length === 0 && <div className="explorer-empty"><h2>No tender locations available</h2></div>}
      {!loading && tenders.length > 0 && (
        <div className="tender-map-layout">
          <section className="map-tender-picker" aria-label="Tender locations">
            <div className="map-picker-heading">
              <div><strong>Choose a tender</strong><span>{markers.length} mapped locations</span></div>
              <button className="button button-dark" type="button" onClick={resetMap}><RotateCcw size={15} /> Reset map</button>
            </div>
            <div className="map-tender-list">
              {tenders.map((tender) => {
                const selected = selectedId === tender._id
                const provenance = getTenderProvenance(tender)
                const hasPosition = Boolean(tenderPosition(tender, geocodes))
                return (
                  <button type="button" className={`map-tender-option ${selected ? 'map-tender-selected' : ''}`} key={tender._id} onClick={() => locateTender(tender)}>
                    <span className="map-tender-option-content">
                      <strong>{tender.title}</strong>
                      <span>{[tender.location?.district, tender.location?.state].filter(Boolean).join(', ') || 'Location not provided'}</span>
                      <span className={provenance.className}>{provenance.label}</span>
                    </span>
                    <span className="map-location-state">{hasPosition ? 'Located' : 'Not mapped'}</span>
                  </button>
                )
              })}
            </div>
            <nav className="map-pagination" aria-label="Tender location pages">
              <button type="button" className="button button-outline" disabled={pagination.page <= 1} onClick={() => changePage(pagination.page - 1)}><ChevronLeft size={14} /> Previous</button>
              <span>Page {pagination.page} of {pagination.pages}</span>
              <button type="button" className="button button-outline" disabled={pagination.page >= pagination.pages} onClick={() => changePage(pagination.page + 1)}>Next <ChevronRight size={14} /></button>
            </nav>
          </section>
          <section className="map-canvas-card" aria-label="Tender map">
            {mapConfiguration ? (
              <>
                <MapContainer center={defaultCenter} zoom={5} scrollWheelZoom className="tender-leaflet-map">
                  <TileLayer attribution={escapeMapHtml(mapConfiguration.attribution)} url={mapConfiguration.tileUrl} />
                  <MapViewport markers={markers} selectedId={selectedId} resetToken={resetToken} />
                  {markers.map(({ tender, position }) => (
                    <Marker
                      key={tender._id}
                      position={position}
                      icon={markerIcon(selectedId === tender._id)}
                      ref={(marker) => { if (marker) markerRefs.current[tender._id] = marker }}
                      eventHandlers={{ click: () => setSelectedId(tender._id) }}
                    >
                      <Popup>
                        <div className="tender-map-popup">
                          <strong>{tender.title}</strong>
                          <span>{tender.department || 'Department not provided'}</span>
                          <span>Estimated value: {formatCurrency(tender.estimatedValue)}</span>
                          <span>{tender.location?.district}, {tender.location?.state}</span>
                          <Link className="button button-dark" to={`/tenders/${tender._id}`}>Open tender details</Link>
                          {tender.location?.coordinates?.approximate && <small>Approximate city/district location</small>}
                        </div>
                      </Popup>
                    </Marker>
                  ))}
                </MapContainer>
                <div className="map-attribution-note">
                  Map tiles: {mapConfiguration.attribution}. <a href={mapConfiguration.copyrightUrl} target="_blank" rel="noopener noreferrer">Provider details</a>.
                </div>
              </>
            ) : <div className="dashboard-loading">Loading map provider…</div>}
          </section>
        </div>
      )}
    </main>
  )
}

function escapeMapHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character])
}
