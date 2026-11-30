import { Link } from 'react-router-dom'
import SectionHeading from './SectionHeading'
import CountryFlag from '../CountryFlag'
import ScrollReveal from '../../ScrollReveal'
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
            <CountryFlag code={country.code} name="" size={28} />
            <strong>{country.name}</strong>
          </Link>
        </ScrollReveal>)}
      </ul>
      <p className="home-destination-more"><Link className="home-text-link" to="/destinations">Compare all destinations</Link></p>
    </div>
  </section>
}
