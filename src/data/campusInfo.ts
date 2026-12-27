// Taken from the college's own pages (hostel, contact, medical, transport) on 27 December 2026.
export const CHECKED_ON = '27 December 2026';
export const SOURCES = {
  hostel: 'https://www.gniotgroup.edu.in/hostel.php',
  contact: 'https://www.gniotgroup.edu.in/contact.php'
};

export const HOSTEL: { title: string; text: string }[] = [
  { title: 'Hostels', text: 'Separate boys’ and girls’ hostels on campus, about 750 students each, with resident wardens.' },
  { title: 'Rooms', text: 'AC and air-cooled rooms for one, two or three people. Each student gets a bed, desk, chair and wardrobe.' },
  { title: 'Food', text: 'Vegetarian mess with breakfast, lunch, evening tea with snacks, and dinner.' },
  { title: 'Evening entry', text: 'Usually by 7:30 PM. Ask your warden for the current time.' },
  { title: 'Leave', text: 'Night or weekend leave needs approval on the hostel portal and written consent from a parent.' },
  { title: 'Visitors', text: 'Day scholars and guests cannot enter rooms. Parents from out of town can ask the Chief Warden in writing for a guest room.' },
  { title: 'Security', text: 'Guarded gates, CCTV and biometric entry.' },
  { title: 'Services', text: 'Wi-Fi, power backup, laundry, gym, indoor games and sports grounds.' },
  { title: 'Medical', text: 'OPD on campus, a doctor on call and an ambulance at all hours. A partner hospital is about 1 km away.' }
];

export interface Contact { name: string; detail?: string; phone: string }
export const URGENT: Contact[] = [
  { name: 'Emergency', detail: 'Police, fire, ambulance', phone: '112' },
  { name: 'Anti-ragging helpline', detail: 'National, 24 hours', phone: '1800-180-5522' }
];
export const OFFICES: Contact[] = [
  { name: 'Reception', phone: '0120-2328214' },
  { name: 'Toll-free helpline', phone: '1800-274-6969' },
  { name: 'Registrar office', phone: '+91 88606 06639' },
  { name: 'Admissions', phone: '+91 88606 06661' },
  { name: 'Transport and bus routes', phone: '+91 88606 06617' },
  { name: 'Placement cell', phone: '+91 88606 06679' }
];
export const GRIEVANCE = 'https://gniot.edugrievance.com/';
