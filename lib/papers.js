// Which papers to fetch. Each one is an ordinary InduPaper page; "form" and "fields" say what to pick before pressing View.
// "pdf" papers have only a PDF button on InduPaper. "off" lists weekdays with no edition (0 is Sunday).
export const KEEP_DAYS = 3;
export const SITE = 'https://www.indupaper.com';
export const PAPERS = [
  { id: 'patrika', name: 'Rajasthan Patrika', city: 'Udaipur', page: '/rajasthan-patrika-udaipur.html', form: '#rajasthanPatrikaForm', dateField: '#rajasthanPatrikaDate', cityField: '#rajasthanPatrikaCity', cityValue: 'udaipur-city' },
  { id: 'bhaskar', name: 'Dainik Bhaskar', city: 'Jaipur', page: '/dainik-bhaskar-jaipur.html', form: '#dainikBhaskarForm', dateField: '#dainikBhaskarDate', cityField: '#dainikBhaskarCity', cityValue: '14-Jaipur' },
  { id: 'et', name: 'The Economic Times', city: 'Delhi', page: '/economic-times-delhi.html', form: '#ETForm', dateField: '#ETDate', cityField: '#ETCity', cityValue: 'delhi' },
  { id: 'toi', name: 'The Times of India', city: 'Delhi', page: '/times-of-india-delhi.html', form: '#TOIForm', dateField: '#TOIDate', cityField: '#TOICity', cityValue: 'delhi' },
  { id: 'ht', name: 'Hindustan Times', city: 'Delhi', page: '/hindustan-times-delhi.html', form: '#hindustanTimesForm', dateField: '#hindustanTimesDate', cityField: '#hindustanTimesSubCity', cityValue: 'delhi' },
  { id: 'bs', name: 'Business Standard', city: 'Delhi', page: '/businessstandard-delhi.html', form: '#businessStandardForm', dateField: '#businessStandardDate', cityField: '#businessStandardCity', cityValue: '5-delhi-en', pdf: true, off: [0] },
];

// Date in India, n days ago, as YYYY-MM-DD.
export const indiaDate = (n = 0, now = Date.now()) => new Date(now + 5.5 * 3600e3 - n * 864e5).toISOString().slice(0, 10);
export const keptDates = (now = Date.now()) => Array.from({ length: KEEP_DAYS }, (_, i) => indiaDate(i, now));
// Papers that come out on this date.
export const papersOn = date => PAPERS.filter(p => !p.off?.includes(new Date(date + 'T00:00Z').getUTCDay()));
