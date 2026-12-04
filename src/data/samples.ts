import { SampleVehicle } from '../types/anpr';

export const SAMPLE_VEHICLES: SampleVehicle[] = [
  {
    id: 'toll-sedan',
    title: 'Highway Toll Lane',
    context: 'Silver Sedan · Daylight Front View',
    imageUrl: '/src/assets/images/sample_sedan_toll_1796382392896.jpg',
    expectedFormat: 'Private White Plate',
  },
  {
    id: 'garage-suv',
    title: 'Parking Barrier',
    context: 'Slate SUV · Overhead Gate Camera',
    imageUrl: '/src/assets/images/sample_suv_garage_1796382393360.jpg',
    expectedFormat: 'Regional State Plate',
  },
  {
    id: 'depot-van',
    title: 'Logistics Bay',
    context: 'Delivery Van · Afternoon Rear View',
    imageUrl: '/src/assets/images/sample_van_depot_1796382393564.jpg',
    expectedFormat: 'Commercial Yellow Plate',
  },
  {
    id: 'night-coupe',
    title: 'Night Corridor',
    context: 'Sports Sedan · Wet Asphalt Lighting',
    imageUrl: '/src/assets/images/sample_night_coupe_1796382394345.jpg',
    expectedFormat: 'Low-Light Illuminated',
  },
];
