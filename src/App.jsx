import { useEffect, useMemo, useRef, useState } from 'react';
import AdminAccess from './AdminAccess.jsx';
import { browserChannel, browserContent, farmBanner, initialContent, parseContent, photoSource, readPublishedContent } from './content.js';
import Gallery from './Gallery.jsx';
import FamilyTree from './FamilyTree.jsx';
import Visit from './Visit.jsx';
import { FarmInquiry } from './WorkspaceAccounts.jsx';
import { HomepageNotice } from './HomepageNotice.jsx';
import { descriptionText, RichDescription } from './RichText.jsx';
import { FarmQuestions, FarmingStory } from './FarmGuide.jsx';
import { FarmPageDirectory, FarmVideos, GrapesPage, ReviewsPage } from './FarmPages.jsx';
import { farmPages, farmPageUrl, publicVisit } from './farmPages.js';
import './landing.css';
import './reference-design.css';
import './dashboard-reference.css';
import './dashboard-forms.css';
import './farm-landing.css';
import './profile.css';

function isAdminPath(pathname = window.location.pathname, search = window.location.search) {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (path === '/login' || path === '/admin' || path.startsWith('/admin/')) return true;
  return new URLSearchParams(search).get('admin') === '1';
}

function preventMediaAction(event) {
  if (event.target instanceof Element && event.target.closest('img, video, [data-public-media]')) event.preventDefault();
}

function Kicker({ children }) {
  return <p className="kicker"><span aria-hidden="true" />{children}</p>;
}

function Brand() {
  return (
    <a className="brand" href={import.meta.env.BASE_URL} aria-label="Aishwary Farms मुख्यपृष्ठ">
      <img src={`${import.meta.env.BASE_URL}assets/Logo/Aishwary.png`} alt="Aishwary Farms" />
    </a>
  );
}

const homeSections = { about: 'farm', story: 'story', crops: 'crops', gallery: 'gallery', family: 'family' };

function Header({ current }) {
  return (
    <header className="header">
      <div className="container masthead glass">
        <Brand />
        <nav aria-label="मुख्य मेनू" lang="en">
          {Object.entries(homeSections).map(([slug, section]) => {
            const page = farmPages.find(entry => entry.slug === slug);
            return <a key={slug} href={current ? farmPageUrl(slug) : `#${section}`} aria-current={current === slug ? 'page' : undefined}>{page.label}</a>;
          })}
        </nav>
        <div className="nav-visit flex flex-wrap justify-end gap-2" lang="en">
          <a className="pill" href={current ? farmPageUrl('visit') : '#visit'}>Find us</a>
          <a className="pill primary" href="/login">Login</a>
        </div>
      </div>
    </header>
  );
}

function Hero({ content }) {
  const sky = useRef(null);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const element = sky.current;
    if (!element) return;
    if (paused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let frame;
    function update() {
      frame = undefined;
      element.style.setProperty('--sky-offset', `${Math.min(window.scrollY * 0.32, 250)}px`);
    }
    function onScroll() {
      if (frame === undefined) frame = requestAnimationFrame(update);
    }
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (frame !== undefined) cancelAnimationFrame(frame);
    };
  }, [paused]);

  return (
    <div className="sky-scene" ref={sky} data-paused={paused}>
      <div className="sky" aria-hidden="true">
        <span className="cloud cloud-one" />
        <span className="cloud cloud-two" />
        <span className="cloud cloud-three" />
      </div>
      <div className="farm-bubbles" aria-hidden="true">{Array.from({length:6},(_,index)=><span key={index} />)}</div>
      <Header />
      <section className="container hero" aria-labelledby="hero-title">
        <div className="hero-copy">
          <Kicker>{content.eyebrow}</Kicker>
          <h1 id="hero-title">{content.title} <em>{content.accent}</em></h1>
          <RichDescription className="public-description" value={content.description} />
          <div className="actions">
            <a className="pill primary" href="#farm" lang="en"><i className="bi bi-flower1" aria-hidden="true" />Explore the farm</a>
            <a className="pill hero-gallery-link" href="#gallery"><i className="bi bi-images" aria-hidden="true" />शेताची झलक</a>
          </div>
        </div>
        <figure className="hero-art">
          <img src={content.image ? photoSource(content.image) : farmBanner()} alt={content.image ? content.caption : 'Aishwary Farms'} fetchPriority="high" />
          {content.image && content.caption && <figcaption><i className="bi bi-camera" aria-hidden="true" />{content.caption}</figcaption>}
        </figure>
      </section>
      <div className="container hero-bottom">
        <dl className="farm-stats glass">
          <div><dt lang="en">Total farmland</dt><dd>{content.acres[0]} <small>एकर</small></dd></div>
          <div><dt lang="en">Grape plots</dt><dd>{content.acres[1]} <small>एकर</small></dd></div>
          <div><dt lang="en">Other crops</dt><dd>{content.acres[2]} <small>एकर</small></dd></div>
        </dl>
        <button className="sky-toggle glass" type="button" onClick={() => setPaused(!paused)} lang="en">
          <span aria-hidden="true">{paused ? '▶' : 'Ⅱ'}</span>{paused ? 'Play animation' : 'Pause animation'}
        </button>
      </div>
    </div>
  );
}

function FarmPageHeader({ page, photo }) {
  return <div className="farm-inner-header" data-farm-page={page.slug}>
    <Header current={page.slug} />
    {page.slug !== 'gallery' && <div className={`container farm-inner-intro${photo ? ' has-photo' : ''}`}>
      <div>
        <Kicker><span lang="en">{page.label}</span></Kicker>
        <h1>{page.title}</h1>
        <p>{page.description}</p>
      </div>
      {photo && <img src={photoSource(photo)} alt="" fetchPriority="high" />}
    </div>}
  </div>;
}

function Farm({ content }) {
  return (
    <section className="container section farm" id="farm" aria-labelledby="farm-title" data-reveal>
      <figure className="farm-photo">
        <img src={content.image ? photoSource(content.image) : farmBanner()} alt={content.image ? content.alt ?? 'ऐश्वर्य फार्म्स' : 'Aishwary Farms'} loading="lazy" />
      </figure>
      <div className="farm-copy">
        <Kicker><span lang="en">The Farm</span></Kicker>
        <h2 id="farm-title">{content.title}</h2>
        <RichDescription className="public-description" value={content.description} />
        <div className="variety-block">
          <h3>द्राक्षांचे वाण <span lang="en">Grape Varieties</span></h3>
          <ul lang="en">
            {content.varieties.filter(Boolean).map((variety, index) => <li key={index}>{variety}</li>)}
          </ul>
        </div>
      </div>
    </section>
  );
}

function Crops({ title, crops }) {
  const visible = crops.filter(crop => crop && crop.visible !== false);
  return (
    <section className="crop-section section" id="crops" aria-labelledby="crop-title">
      <div className="container" data-reveal>
        <Kicker><span lang="en">Our Crops</span></Kicker>
        <h2 id="crop-title">{title}</h2>
        <div className="mt-7 grid grid-cols-1 gap-4 min-[366px]:grid-cols-2 min-[1001px]:grid-cols-4">
          {visible.map((crop) => (
            <article className="crop-card glass" key={crop.id}>
              {crop.photo && <figure>
                <img src={photoSource(crop.photo)} alt={crop.alt} loading="lazy" />
                {crop.illustrative && <figcaption>प्रातिनिधिक छायाचित्र</figcaption>}
              </figure>}
              <div className="crop-copy">
                <p className="small-caps" lang="en">{crop.english}</p>
                <h3>{crop.name}</h3>
                <RichDescription className="public-description" value={crop.description} />
                {crop.season && <p>{crop.season}</p>}
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function Homepage({ content, visit, groups, summaries }) {
  const familyFeature = groups.find(group => group.id === 'gallery-2')?.items.find(item => !item.video);
  return <div className="farm-home">
    <HomepageNotice notice={content.homepageNotice} />
    <Farm content={content.farm} />
    <div className="home-stage-band"><FarmingStory content={content} galleryHref="#gallery" /></div>
    <Crops title={content.cropTitle} crops={content.crops} />
    <Gallery title={content.galleryTitle} description={content.galleryDescription} groups={groups} preview />
    <section className="container section home-family" id="family" aria-labelledby="home-family-title">
      <div className="home-family-feature">
        <img src={familyFeature ? photoSource(familyFeature.src) : farmBanner()} alt={familyFeature ? 'ऐश्वर्य फार्म्सच्या वेलीवरचे द्राक्षांचे घड' : 'ऐश्वर्य फार्म्स · कुंभारीतली आमची शेती'} loading="lazy" />
        <div>
          <Kicker><span lang="en">Our Family</span></Kicker>
          <h2 id="home-family-title">{content.familyTitle}</h2>
          <p>निवृत्ती आणि भीमाबाई जाधव यांच्यापासून पुढच्या पिढ्यांपर्यंत. कुंभारीतल्या आमच्या कुटुंबाची ओळख वंशवृक्षातून करून घ्या.</p>
          <a className="pill" href={farmPageUrl('family')}>वंशवृक्ष पाहा</a>
        </div>
      </div>
    </section>
    <Visit content={visit} />
    <FarmInquiry />
    <FarmQuestions content={{ ...content, visit }} />
    <FarmPageDirectory summaries={summaries} />
  </div>;
}

export default function App() {
  const [admin, setAdmin] = useState(() => isAdminPath());
  const [content, setContent] = useState(initialContent);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    function sync() { setAdmin(isAdminPath()); }
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    async function load() {
      const local = await browserContent()
        .then((value) => value && parseContent(value))
        .catch((err) => {
          console.warn('[App] Local content is corrupt; falling back.', err);
          return null;
        });
      const next = local ?? await readPublishedContent({ signal: controller.signal })
        .catch((err) => {
          if (err.name !== 'AbortError') console.warn('[App] Could not load published content.', err);
          return null;
        });
      if (active) {
        setContent(next ?? initialContent);
        setReady(true);
      }
    }

    const channel = 'BroadcastChannel' in window ? new BroadcastChannel(browserChannel) : null;
    if (channel && !admin) channel.onmessage = load;
    void load();
    return () => {
      active = false;
      controller.abort();
      channel?.close();
    };
  }, [admin]);

  useEffect(() => {
    if (admin) return;
    const sectionId = window.location.hash.slice(1);
    if (sectionId) document.getElementById(sectionId)?.scrollIntoView({ behavior: 'auto' });

    if (!window.IntersectionObserver || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.remove('awaiting-reveal');
        observer.unobserve(entry.target);
      }
    }, { rootMargin: '0px 0px 8% 0px', threshold: 0.1 });

    const sections = document.querySelectorAll('[data-reveal]');
    for (const section of sections) {
      if (section.getBoundingClientRect().top < window.innerHeight) continue;
      section.classList.add('awaiting-reveal');
      observer.observe(section);
    }
    return () => {
      observer.disconnect();
      sections.forEach((section) => section.classList.remove('awaiting-reveal'));
    };
  }, [admin, ready]);

  const adminView = useMemo(
    () => <AdminAccess content={content} onChange={setContent} ready={ready} />,
    [content, ready]
  );

  if (admin) return adminView;

  const page = farmPages.find(entry => location.pathname.replace(/\/$/, '') === farmPageUrl(entry.slug));
  const visit = publicVisit(content.visit);
  const publicGroups = content.gallery.map(group => ({...group, items:group.items.filter(item=>item.visible !== false)})).filter(group=>group.items.length);
  const gallery = <Gallery title={content.galleryTitle} description={content.galleryDescription} groups={publicGroups} />;
  const publicMedia = publicGroups.flatMap(group => group.items);
  const pagePhoto = {
    about: content.farm.image,
    crops: content.crops.find(crop => crop.visible !== false && crop.photo)?.photo,
    story: publicGroups.find(group => group.id === 'gallery-0')?.items.find(item => !item.video)?.src,
    grapes: content.hero.image,
    visit: content.farm.image,
  }[page?.slug];
  const summaries = {
    about: descriptionText(content.farm.description),
    grapes: content.farm.varieties.filter(Boolean).join(', '),
    crops: content.crops.filter(crop=>crop.visible !== false).map(crop=>crop.name).filter(Boolean).join(', '),
    gallery: `${publicMedia.filter(item=>!item.video).length} फोटो · ${publicGroups.length} गट`,
    videos: `${publicMedia.filter(item=>item.video).length} व्हिडिओ`,
    family: content.familyTitle,
    visit: `${visit.address} · ${visit.phones[0] || ''}`,
  };
  const pages = {
    about: <Farm content={content.farm} />,
    story: <FarmingStory content={content} />,
    grapes: <GrapesPage content={content} />,
    crops: <Crops title={content.cropTitle} crops={content.crops} />,
    gallery,
    videos: <FarmVideos groups={publicGroups} />,
    family: <FamilyTree title={content.familyTitle} labels={content.familyLabels} />,
    visit: <><Visit content={visit} /><FarmInquiry /><FarmQuestions content={{...content,visit}} /></>,
    reviews: <ReviewsPage visit={visit} />,
    faq: <FarmQuestions content={{...content,visit}} />,
  };

  return (
    <div className="public-site" id="top" onContextMenu={preventMediaAction} onDragStart={preventMediaAction} onCopy={preventMediaAction}>
      <a className="skip-link" href="#main">मुख्य मजकुराकडे जा</a>
      {page ? <FarmPageHeader page={page} photo={pagePhoto} /> : <Hero content={content.hero} />}
      <main id="main">
        {page ? pages[page.slug] : <Homepage content={content} visit={visit} groups={publicGroups} summaries={summaries} />}
        {page && <FarmPageDirectory current={page.slug} />}
      </main>
      <footer className="landing-footer">
        <div className="container footer">
          <div><strong>Aishwary Farms</strong><p>{visit.address}</p></div>
          <nav aria-label="Footer" lang="en"><a href={farmPageUrl('about')}>The Farm</a><a href={farmPageUrl('grapes')}>Grape Varieties</a><a href={farmPageUrl('visit')}>Contact</a><a href={farmPageUrl('reviews')}>Google Reviews</a></nav>
          <a href="#top">वर जा</a>
        </div>
      </footer>
    </div>
  );
}
