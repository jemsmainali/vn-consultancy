import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { siteContentReady } from '../../data/siteContent'
import { siteContent } from '../../data/siteContent'
import { API_BASE } from '../../api'
import { fromManagedItem, galleryPhotos, galleryTagFor } from '../../data/galleryPhotos'
import PhotoLightbox from '../ui/PhotoLightbox'
import ScrollReveal from '../../ScrollReveal'
import CountUp from './CountUp'
import SectionHeading from './SectionHeading'
import '../../success-stories.css'

const complete = (story) => story.permitted === true && [story.name, story.university, story.country, story.quote, story.photo?.src, story.photo?.alt].every(siteContentReady)

function StoryCard({ story }) {
  const [available, setAvailable] = useState(true)
  if (!available) return null
  return <article className="story-data-card">
    <img src={story.photo.src} alt={story.photo.alt} loading="lazy" onError={() => setAvailable(false)} />
    <blockquote>{story.quote}</blockquote>
    <h3>{story.name}</h3><p>{story.university} · {story.country}</p>
  </article>
}

// Real visa-granted posters from the gallery, as an auto-scrolling showcase. Click a poster to enlarge it.
function VisaShowcase() {
  // Success stories staff mark (with the student's permission) in Gallery admin come first, then the visa posters.
  const [managed, setManaged] = useState([])
  useEffect(() => {
    const controller = new AbortController()
    fetch(`${API_BASE}/gallery?success_story=true`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : []))
      .then((items) => setManaged(Array.isArray(items) ? items.map((item) => fromManagedItem(item, API_BASE)) : []))
      .catch(() => {})
    return () => controller.abort()
  }, [])
  const posters = useMemo(() => [...managed, ...galleryPhotos.filter((photo) => photo.category === 'visa')], [managed])
  const [open, setOpen] = useState(-1)
  if (!posters.length) return null
  const move = (step) => setOpen((index) => (index + step + posters.length) % posters.length)
  const card = (photo, index, hidden) => <li key={`${hidden ? 'copy-' : ''}${photo.id}`} className="visa-card" aria-hidden={hidden || undefined}>
    <button type="button" tabIndex={hidden ? -1 : 0} onClick={() => setOpen(index)} aria-label={`Enlarge: ${photo.caption}`}>
      <img src={photo.thumbSrc} alt={hidden ? '' : photo.alt} width="240" height="300" loading="lazy" decoding="async" />
      {galleryTagFor(photo) && <span className="visa-card-tag">{galleryTagFor(photo)}</span>}
    </button>
  </li>
  return <>
    <ScrollReveal className="visa-showcase" direction="fade-in" delay={120}>
      <ul className="visa-track">
        {posters.map((photo, index) => card(photo, index, false))}
        {posters.map((photo, index) => card(photo, index, true))}
      </ul>
    </ScrollReveal>
    <ScrollReveal className="visa-showcase-foot" delay={160}>
      <p><strong><CountUp value={posters.length} /></strong> visa approvals celebrated by VN Group students.</p>
      <Link className="home-text-link" to="/gallery">See the full gallery</Link>
    </ScrollReveal>
    {open >= 0 && <PhotoLightbox photos={posters} index={open} onClose={() => setOpen(-1)} onMove={move} />}
  </>
}

export default function SuccessStories() {
  const stories = siteContent.home.successStories.filter(complete)
  return <section id="stories" className="data-section stories-data-section">
    <div className="data-container"><SectionHeading eyebrow="Success stories" title="Students who made it" description="Real visa approvals from VN Group students, shared in our gallery." /></div>
    <VisaShowcase />
    {stories.length > 0 && <div className="data-container"><div className="story-data-grid">{stories.map((story) => <StoryCard key={story.name} story={story} />)}</div></div>}
  </section>
}
