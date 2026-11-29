export const farmListing = {
  address: 'Sugar Factory Road, Kumbhari, Ranwad, Maharashtra 422308',
  phone: '072187 94501',
  map: 'https://www.google.com/maps?cid=14735875485989078467',
  reviews: 'https://www.google.com/search?q=Aishwary+Farms+Kumbhari+reviews',
  website: 'https://aishwaryfarm.netlify.app/',
};

export const farmPages = [
  {slug:'about', label:'The Farm', title:'कुंभारीतली आमची शेती', description:'जाधव कुटुंबाची शेती, शेताची मांडणी आणि लागवड.'},
  {slug:'story', label:'Growing Stages', title:'पालवीपासून तोडणीपर्यंत', description:'द्राक्षवेलीच्या वाढीचे चार टप्पे, शेतातल्या फोटोंसह.'},
  {slug:'grapes', label:'Grape Varieties', title:'द्राक्षांचे वाण', description:'ऐश्वर्य फार्म्सच्या द्राक्षबागेत नोंदवलेले वाण.'},
  {slug:'crops', label:'Crops', title:'शेतातली पिकं', description:'द्राक्षांसह गहू, टोमॅटो आणि कांद्याची ओळख.'},
  {slug:'gallery', label:'Gallery', title:'शेताची गॅलरी', description:'वेली, घड, तोडणी आणि शेतातील व्हिडिओ.'},
  {slug:'videos', label:'Farm Videos', title:'शेताचे व्हिडिओ', description:'ऐश्वर्य फार्म्सच्या गॅलरीतील व्हिडिओ एका पानावर.'},
  {slug:'family', label:'Family', title:'जाधव कुटुंब', description:'शेतीशी जोडलेल्या जाधव कुटुंबाचा वंशवृक्ष.'},
  {slug:'visit', label:'Visit & Contact', title:'कुंभारीत भेटूया', description:'पूर्ण पत्ता, नकाशा, फोन आणि भेटीपूर्वीची माहिती.'},
  {slug:'reviews', label:'Google Reviews', title:'Google वरील ऐश्वर्य फार्म्स', description:'शेताची Google नोंद, अभिप्राय आणि शेअर करण्यासाठी लिंक.'},
  {slug:'faq', label:'FAQ', title:'शेताबद्दल सामान्य प्रश्न', description:'पिकं, द्राक्षांचे वाण आणि भेटीबद्दल प्रश्नोत्तरं.'},
];

export const farmPageUrl = slug => `${import.meta.env.BASE_URL}farm/${slug}`;

export function publicVisit(content) {
  const address = content.address === 'Aishwary Farms · कुंभारी, महाराष्ट्र' ? farmListing.address : content.address;
  const digits = value => value.replace(/\D/g,'').slice(-10);
  const phones = content.phones.some(phone => digits(phone) === digits(farmListing.phone))
    ? content.phones : [farmListing.phone,...content.phones];
  return {...content,address,phones};
}
