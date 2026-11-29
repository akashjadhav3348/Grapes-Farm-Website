import { useState } from 'react';
import { farmListing, farmPages, farmPageUrl } from './farmPages.js';
import { farmBanner, photoSource } from './content.js';
import Gallery from './Gallery.jsx';

const pageIcons = {
  about:'flower1', story:'sun', grapes:'basket2', crops:'flower2', gallery:'images',
  videos:'play-circle', family:'diagram-3', visit:'geo-alt', reviews:'star', faq:'question-circle',
};

export function FarmPageDirectory({ current, summaries }) {
  return <section className="container section farm-page-directory" aria-labelledby="farm-page-directory">
    <h2 id="farm-page-directory">ऐश्वर्य फार्म्सची ओळख</h2>
    <div className="farm-page-grid">
      {farmPages.filter(page => page.slug !== current).map(page => <a key={page.slug} href={farmPageUrl(page.slug)}>
        <span className="farm-page-icon" aria-hidden="true"><i className={`bi bi-${pageIcons[page.slug]}`} /></span>
        <strong>{page.title}</strong><span>{summaries?.[page.slug] || page.description}</span>
        <span className="farm-page-open">अधिक पाहा</span>
      </a>)}
    </div>
  </section>;
}

export function FarmVideos({ groups }) {
  return <Gallery title="शेतातील दृश्यं" groups={groups} videosOnly />;
}

export function GrapesPage({ content }) {
  const varieties = content.farm.varieties.filter(name => name.trim());
  return <section className="container section vineyard-page">
    <div><h2>बागेतले द्राक्षांचे वाण</h2>
      <p>कुंभारीतील द्राक्षबागेत वेगवेगळ्या वाणांची लागवड आहे. खाली शेताच्या नोंदींमधील वाण दिले आहेत.</p>
      <ul lang="en">{varieties.map((name,index) => <li key={index}>{name}</li>)}</ul>
      <p>सध्या कोणता वाण उपलब्ध आहे हे जाणून घेण्यासाठी <a href={farmPageUrl('visit')}>शेताशी संपर्क करा</a>.</p>
    </div>
    <img src={content.hero.image ? photoSource(content.hero.image) : farmBanner()} alt={content.hero.image ? content.hero.caption : 'Aishwary Farms'} />
  </section>;
}

export function ReviewsPage({ visit }) {
  const [message,setMessage] = useState('');
  async function share() {
    const url = new URL(farmPageUrl('reviews'), farmListing.website).href;
    try {
      if (navigator.share) await navigator.share({title:'Aishwary Farms',url});
      else {
        await navigator.clipboard.writeText(url);
        setMessage('शेअर करण्यासाठी लिंक कॉपी केली.');
      }
    } catch (error) {
      if (error.name !== 'AbortError') setMessage(url);
    }
  }
  return <section className="container section farm-listing">
    <h2>Aishwary Farms</h2><address>{visit.address}</address>
    <p>अभ्यागतांचे सध्याचे अभिप्राय आणि शेताची नोंद Google वर पाहा.</p>
    <div className="farm-listing-actions">
      <a className="pill primary" href={farmListing.reviews}>Google reviews</a>
      <a className="pill" href={farmListing.map}>Directions</a>
      <a className="pill" href="tel:+917218794501">Call</a>
      <a className="pill" href={farmListing.website}>Website</a>
      <button className="pill" type="button" onClick={share}>Share</button>
    </div>
    {message && <p role="status">{message}</p>}
  </section>;
}
