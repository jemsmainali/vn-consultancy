import { Link } from 'react-router-dom'
import SectionHeading from './SectionHeading'
import CountryFlag from '../CountryFlag'
import ScrollReveal from '../../ScrollReveal'
import '../../trust.css'
import { destinationPath, destinations } from '../../data/destinations/registry'

// Featured countries come first, in this order; every other guide follows in registry order.
const featured = ['australia', 'japan', 'united-kingdom', 'india', 'united-states', 'canada', 'south-korea']
const ordered = [
  ...featured.map((slug) => destinations.find((country) => country.slug === slug)).filter(Boolean),
  ...destinations.filter((country) => !featured.includes(country.slug)),
]

// Homepage teaser: one flag + name link per destination guide. Full details live on /destinations/:slug.
export default function DestinationCards() {
  return <section id="destinations" className="data-section destination-cards-section">
    <div className="data-container">
      <SectionHeading eyebrow="Study destinations" title="Where would you like to study?" description="Detailed guides with admission, scholarships, visa and work information. See every destination in one place." />
      <ul className="home-country-list">
        {ordered.map((country, index) => <ScrollReveal as="li" key={country.slug} delay={(index % 5) * 60}>
          <Link className="home-country-link" to={destinationPath(country)}>
            {country.image && <img className="home-country-photo" src={country.image.src} srcSet={country.image.srcSet} sizes="(max-width: 760px) 46vw, (max-width: 1100px) 31vw, 270px" width={country.image.width} height={country.image.height} alt="" loading="lazy" decoding="async" />}
            <span className="home-country-meta">
              <CountryFlag code={country.code} name="" size={24} />
              <strong>{country.name}</strong>
            </span>
          </Link>
        </ScrollReveal>)}
      </ul>
      <p className="home-destination-more"><Link className="home-text-link" to="/destinations">Compare all destinations</Link></p>
    </div>
  </section>
}
