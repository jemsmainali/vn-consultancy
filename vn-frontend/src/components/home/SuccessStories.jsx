import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { siteContentReady } from '../../data/siteContent'
import { siteContent } from '../../data/siteContent'
import { API_BASE } from '../../api'
import { fromManagedItem, galleryPhotos } from '../../data/galleryPhotos'
import PhotoLightbox from '../ui/PhotoLightbox'
import ScrollReveal from '../../ScrollReveal'
import SectionHeading from './SectionHeading'
import '../../success-stories.css'

// A written story is shown only with the student's permission and complete real details.
const complete = (story) => story.permitted === true && [story.name, story.university, story.country, story.quote, story.photo?.src, story.photo?.alt].every(siteContentReady)

const AUTOPLAY_MS = 5500
const REMOVED_STORY_PHOTO_IDS = new Set(['visa-usa-sanjeev-tamang', 'visa-usa-bishal-deula'])
const perViewNow = () => {
  if (typeof window === 'undefined' || !window.matchMedia) return 3
  if (window.matchMedia('(max-width: 640px)').matches) return 1
  if (window.matchMedia('(max-width: 980px)').matches) return 2
  return 3
}

// "Anil Adhikari — Australian student visa granted" -> name + what happened.
const splitCaption = (caption = '') => {
  const [name, ...rest] = caption.split(' — ')
  return { name: name.trim(), detail: rest.join(' — ').trim() }
}

function Check() {
  return <svg className="story-check" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9" /><path d="m8 12.4 2.7 2.7L16 9.6" /></svg>
}

function StoryCard({ item, onOpen }) {
  const [available, setAvailable] = useState(true)
  if (!available) return null
  if (item.kind === 'student') {
    const { name, detail, country, src } = item
    return <article className="story-card story-card--quote">
      <button type="button" className="story-avatar-button" onClick={onOpen} aria-label={`Enlarge poster: ${name}`}>
        <img className="story-avatar" src={src} alt={`${name}, ${country} student visa`} width="96" height="96" loading="lazy" onError={() => setAvailable(false)} />
      </button>
      <p className="story-name">{name}</p>
      <p className="story-detail"><Check />{detail}</p>
      <p className="story-line">{name} has been granted a student visa for {country}. We are proud of you!</p>
    </article>
  }
  if (item.kind === 'story') {
    const { story } = item
    return <article className="story-card story-card--quote">
      <img className="story-avatar" src={story.photo.src} alt={story.photo.alt} width="72" height="72" loading="lazy" onError={() => setAvailable(false)} />
      <blockquote>{story.quote}</blockquote>
      <p className="story-name">{story.name}</p>
      <p className="story-detail">{story.university} · {story.country}</p>
    </article>
  }
  const { name, detail } = splitCaption(item.photo.caption)
  return <article className="story-card">
    <button type="button" className="story-poster" onClick={onOpen} aria-label={`Enlarge: ${item.photo.caption}`}>
      <img src={item.photo.thumbSrc} alt={item.photo.alt} width="480" height="600" loading="lazy" decoding="async" onError={() => setAvailable(false)} />
    </button>
    <p className="story-name">{name}</p>
    {detail && <p className="story-detail"><Check />{detail}</p>}
    <p className="story-line">Congratulations from all of us at VN Group!</p>
  </article>
}

export default function SuccessStories() {
  // Items marked as a success story in Gallery admin (with the student's permission) come first.
  const [managed, setManaged] = useState([])
  useEffect(() => {
    const controller = new AbortController()
    fetch(`${API_BASE}/gallery?success_story=true`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : []))
      .then((rows) => setManaged(Array.isArray(rows) ? rows.map((row) => fromManagedItem(row, API_BASE)) : []))
      .catch(() => {})
    return () => controller.abort()
  }, [])

  const posters = useMemo(() => [
    ...managed,
    ...galleryPhotos.filter((photo) => photo.category === 'visa'),
  ].filter((photo) => !REMOVED_STORY_PHOTO_IDS.has(photo.id)), [managed])
  const items = useMemo(() => {
    const toItem = (photo, index) => {
      const match = /^visa-(australia|usa)-/.exec(photo.id)
      // Round student photos are cropped from the poster (public/images/stories/<poster id>.jpg) for these two poster designs.
      if (!match) return { kind: 'poster', id: photo.id, photo, posterIndex: index }
      const { name, detail } = splitCaption(photo.caption)
      return { kind: 'student', id: photo.id, name, detail, country: match[1] === 'usa' ? 'the USA' : 'Australia', src: `/images/stories/${photo.id}.jpg`, posterIndex: index }
    }
    const all = posters.map(toItem)
    const written = siteContent.home.successStories.filter(complete).map((story) => ({ kind: 'story', id: `story-${story.name}`, story }))
    const students = all.filter((item) => item.kind === 'student')
    // Compact round-photo cards only; the full poster set stays in the gallery. Posters are the fallback if there are none.
    return written.length || students.length ? [...written, ...students] : all
  }, [posters])

  const [perView, setPerView] = useState(perViewNow)
  const [page, setPage] = useState(0)
  const [paused, setPaused] = useState(false)
  const [open, setOpen] = useState(-1)
  const touchStart = useRef(null)

  useEffect(() => {
    const onResize = () => setPerView(perViewNow())
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  const pages = Math.max(1, Math.ceil(items.length / perView))
  const go = useCallback((next) => setPage(((next % pages) + pages) % pages), [pages])
  useEffect(() => { if (page >= pages) setPage(0) }, [page, pages])

  const reduceMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  useEffect(() => {
    if (paused || open >= 0 || reduceMotion || pages < 2) return undefined
    const timer = setInterval(() => setPage((current) => (current + 1) % pages), AUTOPLAY_MS)
    return () => clearInterval(timer)
  }, [paused, open, reduceMotion, pages])

  if (!items.length) return null
  const firstItem = Math.min(page * perView, Math.max(0, items.length - perView))
  const move = (step) => setOpen((index) => (index + step + posters.length) % posters.length)

  return <section id="stories" className="data-section stories-data-section" aria-labelledby="stories-title">
    <div className="data-container">
      <SectionHeading eyebrow="Success stories" title="Students who made it" id="stories-title" description="Real visa approvals from VN Group students." />
      <ScrollReveal
        className="story-carousel"
        direction="fade-in"
        delay={100}
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onFocus={() => setPaused(true)}
        onBlur={() => setPaused(false)}
        onTouchStart={(event) => { touchStart.current = event.touches[0].clientX }}
        onTouchEnd={(event) => {
          if (touchStart.current == null) return
          const delta = event.changedTouches[0].clientX - touchStart.current
          touchStart.current = null
          if (Math.abs(delta) > 50) go(page + (delta < 0 ? 1 : -1))
        }}
      >
        <div className="story-viewport">
          <ul className="story-track" style={{ transform: `translateX(-${(firstItem * 100) / perView}%)` }}>
            {items.map((item, index) => {
              const visible = index >= firstItem && index < firstItem + perView
              return <li key={item.id} className={`story-slide${visible ? ' is-visible' : ''}`} style={{ flexBasis: `${100 / perView}%` }} aria-hidden={!visible || undefined} inert={visible ? undefined : ''}>
                <StoryCard item={item} onOpen={() => setOpen(item.posterIndex)} />
              </li>
            })}
          </ul>
        </div>
        {pages > 1 && <div className="story-dots" role="group" aria-label="Choose a group of stories">
          {Array.from({ length: pages }, (_, index) => <button key={index} type="button" className={index === page ? 'is-active' : ''} aria-label={`Stories ${index + 1} of ${pages}`} aria-current={index === page || undefined} onClick={() => go(index)} />)}
        </div>}
      </ScrollReveal>
      <p className="story-foot"><Link className="home-text-link" to="/gallery">See the full gallery</Link></p>
    </div>
    {open >= 0 && <PhotoLightbox photos={posters} index={open} onClose={() => setOpen(-1)} onMove={move} />}
  </section>
}
