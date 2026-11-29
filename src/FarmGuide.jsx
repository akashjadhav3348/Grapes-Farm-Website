import { photoSource } from './content.js';
import { farmPageUrl } from './farmPages.js';
import { RichDescription } from './RichText.jsx';

const vineyardStages = [
  ['gallery-0', 'नव्या पालवीपासून वेलीच्या वाढीची सुरुवात दिसते. कोवळ्या पानांचा रंग आणि आकार या टप्प्याच्या छायाचित्रांत जवळून पाहता येतो.'],
  ['gallery-1', 'द्राक्षबागेतल्या वेली रांगांमध्ये वाढतात. या टप्प्यात वेलींचा विस्तार आणि बागेची मांडणी फोटोंमधून दिसते.'],
  ['gallery-2', 'वेलीवर तयार झालेले द्राक्षांचे घड या फोटोंमध्ये जवळून पाहता येतात.'],
  ['gallery-3', 'तोडणीनंतरची द्राक्षं आणि ती ठेवण्यासाठी वापरलेले क्रेट्स या टप्प्याच्या फोटोंमध्ये पाहता येतात.'],
];

export function FarmingStory({ content, galleryHref = farmPageUrl('gallery') }) {
  const stages = vineyardStages.flatMap(([id, explanation]) => {
    const group = content.gallery.find(entry => entry.id === id);
    const photo = group?.items.find(item => !item.video && item.visible !== false);
    return photo ? [{group, photo, explanation}] : [];
  });
  const farms = (content.additionalFarms ?? []).filter(farm => farm.visible);
  if (!stages.length && !farms.length) return null;
  return <section className="container section farming-story" id="story" aria-labelledby="story-title">
    <p className="kicker"><span aria-hidden="true" /> From the vineyard</p>
    <h2 id="story-title">पालवीपासून तोडणीपर्यंत</h2>
    {stages.length > 0 && <>
      <p>द्राक्षवेलीची नवी पालवी, वाढणाऱ्या वेली, तयार झालेले घड आणि तोडणी. ऐश्वर्य फार्म्सच्या फोटोंमधून द्राक्षबागेतील हे टप्पे पाहा.</p>
      <div className="story-photos">{stages.map(({group, photo, explanation}) => <figure key={group.id}>
        <img loading="lazy" src={photoSource(photo.thumb || photo.src)} alt={photo.caption || group.label} />
        <figcaption><h3>{group.label}</h3><p>{explanation}</p></figcaption>
      </figure>)}</div>
      <a className="pill" href={galleryHref}>शेताचे फोटो पाहा</a>
    </>}
    {farms.map(farm => <article key={farm.id}><h3>{farm.name}</h3><p>{farm.village}</p><RichDescription className="public-description" value={farm.description} /></article>)}
  </section>;
}

export function FarmQuestions({ content }) {
  const crops = content.crops.filter(crop => crop.visible !== false && crop.name.trim());
  const varieties = content.farm.varieties.filter(value => value.trim());
  return <section className="container section farm-questions" aria-labelledby="farm-questions-title">
    <div>
      <p className="kicker"><span aria-hidden="true" /> Visit planning</p>
      <h2 id="farm-questions-title">भेटीपूर्वी जाणून घ्या</h2>
      <a className="pill primary" href={farmPageUrl('visit')}>संपर्क आणि नकाशा</a>
    </div>
    <div className="farm-question-list">
      <details><summary>ऐश्वर्य फार्म्स कुठे आहे?</summary><p>{content.visit.address}. <a href={farmPageUrl('visit')}>नकाशा आणि दिशा पाहा</a>.</p></details>
      {crops.length > 0 && <details><summary>शेतात कोणती पिकं घेतली जातात?</summary><p>{crops.map(crop => crop.name).join(', ')}. <a href={farmPageUrl('crops')}>पिकांची माहिती पाहा</a>.</p></details>}
      {varieties.length > 0 && <details><summary>द्राक्षांचे कोणते वाण आहेत?</summary><p lang="en">{varieties.join(', ')}.</p></details>}
      <details><summary>शेताला भेट देण्यासाठी काय करावं?</summary><p>यायच्या आधी संपर्क करा. भेटीची वेळ आणि सध्या कोणती पिकं उपलब्ध आहेत हे फोनवर विचारता येईल. <a href={farmPageUrl('visit')}>संपर्क क्रमांक पाहा</a>.</p></details>
    </div>
  </section>;
}
