import { useEffect, useState } from 'react'
import { siteContent, siteContentReady } from '../../data/siteContent'
import { paymentNotice } from '../../data/legalContent'
import ScrollReveal from '../../ScrollReveal'
import SectionHeading from './SectionHeading'

function Icon({ name }) {
  const paths = {
    shield: <><path d="M12 3 5 6v5.5c0 4.3 2.8 7.6 7 9.5 4.2-1.9 7-5.2 7-9.5V6z" /><path d="m9 12 2.2 2.2L15.5 10" /></>,
    pin: <><path d="M18 9.6c0 5-6 10.4-6 10.4S6 14.6 6 9.6a6 6 0 1 1 12 0Z" /><circle cx="12" cy="9.5" r="2.3" /></>,
    clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
    badge: <><circle cx="12" cy="9" r="5" /><path d="m9 13.5-1.5 7 4.5-2.5 4.5 2.5-1.5-7" /></>,
  }
  return <svg className="trust-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>
}

// Shown only once VN Group's real registration details are filled in (siteContent.brand.registration).
export function RegisteredStrip() {
  const registration = siteContent.brand.registration
  if (!registration || !siteContentReady(registration.name)) return null
  const details = [siteContentReady(registration.authority) && registration.authority, siteContentReady(registration.number) && `Registration no. ${registration.number}`].filter(Boolean)
  return <section className="trust-strip" aria-label="Company registration">
    <div className="data-container trust-strip-inner">
      <Icon name="badge" />
      <p><strong>Registered company:</strong> {registration.name}{details.length > 0 && <> · {details.join(' · ')}</>}</p>
    </div>
  </section>
}

// Plain-language reminder built from the official payment notice already shown at sign-up.
export function SafetyNotice() {
  const { whatsappNumber } = siteContent.contact
  const whatsappReady = siteContentReady(whatsappNumber)
  return <section id="stay-safe" className="data-section trust-safety-section" aria-labelledby="stay-safe-title">
    <div className="data-container">
      <ScrollReveal className="trust-safety">
        <Icon name="shield" />
        <div>
          <p className="data-eyebrow">Stay safe</p>
          <h2 id="stay-safe-title">{paymentNotice.en.title}</h2>
          <p>{paymentNotice.en.body}</p>
          <p lang="ne" className="trust-safety-ne">{paymentNotice.ne.body}</p>
          <ul>
            <li>Our official phone, WhatsApp and email are in the footer and on the Contact page.</li>
            {whatsappReady && <li>Unsure about a payment request? <a href={`https://wa.me/${whatsappNumber.replace(/\D/g, '')}`} target="_blank" rel="noopener noreferrer">Message us on WhatsApp</a> before you pay.</li>}
          </ul>
        </div>
      </ScrollReveal>
    </div>
  </section>
}

// "Open now" / "Closed now" from the real opening hours, evaluated in Nepal time whatever the visitor's timezone.
function useOpenNow(hours) {
  const compute = () => {
    if (!hours) return null
    try {
      const parts = new Intl.DateTimeFormat('en-US', { timeZone: hours.timeZone, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date())
      const get = (type) => parts.find((part) => part.type === type)?.value
      const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday'))
      const minutes = Number(get('hour')) * 60 + Number(get('minute'))
      const toMinutes = (value) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5))
      return hours.openDays.includes(day) && minutes >= toMinutes(hours.opens) && minutes < toMinutes(hours.closes)
    } catch { return null }
  }
  const [open, setOpen] = useState(compute)
  useEffect(() => {
    const timer = setInterval(() => setOpen(compute), 60000)
    return () => clearInterval(timer)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return open
}

// Shown only once the real address (and optionally hours / map link) are supplied in siteContent.contact.
export function VisitUs() {
  const { address, officeHours, mapEmbedUrl, openingHours } = siteContent.contact
  const openNow = useOpenNow(openingHours)
  if (!siteContentReady(address)) return null
  const directions = siteContentReady(mapEmbedUrl) ? mapEmbedUrl : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`
  return <section id="visit" className="data-section trust-visit-section" aria-labelledby="visit-title">
    <div className="data-container">
      <SectionHeading eyebrow="Visit us" title="Come and meet the team" id="visit-title" />
      <ScrollReveal className="trust-visit">
        <p><Icon name="pin" /><span>{address}</span></p>
        {siteContentReady(officeHours) && <p><Icon name="clock" /><span>{officeHours}</span></p>}
        {openNow !== null && <p className={`trust-open ${openNow ? 'is-open' : 'is-closed'}`} role="status"><span aria-hidden="true" className="trust-open-dot" />{openNow ? 'Open now' : 'Closed now'}</p>}
        <a className="home-text-link" href={directions} target="_blank" rel="noopener noreferrer">Get directions</a>
      </ScrollReveal>
    </div>
  </section>
}
