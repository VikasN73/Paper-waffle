// Which papers to fetch. Each one is an ordinary InduPaper page; "form" and "fields" say what to pick before pressing View.
export const KEEP_DAYS = 3;
export const SITE = 'https://www.indupaper.com';
export const PAPERS = [
  { id: 'patrika', name: 'Rajasthan Patrika', city: 'Udaipur', page: '/rajasthan-patrika-udaipur.html', form: '#rajasthanPatrikaForm', dateField: '#rajasthanPatrikaDate', cityField: '#rajasthanPatrikaCity', cityValue: 'udaipur-city' },
  { id: 'et', name: 'The Economic Times', city: 'Delhi', page: '/economic-times-delhi.html', form: '#ETForm', dateField: '#ETDate', cityField: '#ETCity', cityValue: 'delhi' },
  { id: 'toi', name: 'The Times of India', city: 'Delhi', page: '/times-of-india-delhi.html', form: '#TOIForm', dateField: '#TOIDate', cityField: '#TOICity', cityValue: 'delhi' },
];

// Date in India, n days ago, as YYYY-MM-DD.
export const indiaDate = (n = 0, now = Date.now()) => new Date(now + 5.5 * 3600e3 - n * 864e5).toISOString().slice(0, 10);
export const keptDates = (now = Date.now()) => Array.from({ length: KEEP_DAYS }, (_, i) => indiaDate(i, now));
