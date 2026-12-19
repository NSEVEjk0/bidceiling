import { createServer } from 'node:http';

const lot = (n) => ({
  lot_number: n, vin: '4T1G11AK7MU512834', year: 2021, make: 'Toyota', model: 'Camry', trim: 'SE',
  primary_damage: 'Front End', secondary_damage: 'Minor Dent', sale_document: 'SALVAGE', run_condition: 'Run & Drive',
  odometer: 34210, location: 'Atlanta, GA', url: 'https://bid.cars/lot/' + n,
  enriched_details: { currentBid: '4200.00', finalBid: '0', trucking: 425, estimatedRetailValue: '21900' },
});

const asks = [
  [2021, 'SE', 31240, 12, 21200], [2021, 'SE', 36800, 28, 21500], [2021, 'SE', 29900, 44, 21850],
  [2021, 'SE', 38500, 61, 21950], [2021, 'SE', 33100, 19, 22100], [2021, 'SE', 35600, 52, 22450],
  [2020, 'SE', 34000, 20, 19400], [2021, 'XLE', 35000, 15, 24900], [2021, 'SE', 69000, 30, 18200], [2021, 'SE', 32000, 140, 22800],
].map(([year, trim, mileage, distance, price], i) => ({
  vin: 'mockask' + i, year, trim, mileage, distance, price, dealer: i < 6 ? 'Peach Motors, GA' : 'Other Dealer, GA',
  url: 'https://www.carfax.com/mock/' + i,
}));

const ended = [
  ['e1', 2021, 'SE', 35200, 'Front End', 'GA', '9250.00'],
  ['e2', 2021, 'SE', 38400, 'Front End', 'GA', '9600.00'],
  ['e3', 2021, 'SE', 41900, 'Front End', 'TN', '9700.00'],
  ['e4', 2021, 'SE', 33800, 'Front End', 'GA', '9800.00'],
  ['e5', 2021, 'SE', 40500, 'Front End', 'AL', '9900.00'],
  ['e6', 2021, 'SE', 39000, 'Front End', 'CA', '9100.00'],
  ['e7', 2021, 'SE', 40000, 'Front End', 'GA', null],
].map(([id, year, trim, odometer, primary_damage, state, finalBid]) => ({
  id, year, make: 'Toyota', model: 'Camry', trim, odometer, primary_damage, location: `Yard, ${state}`,
  finalBid, soldDate: '2026-12-12', url: 'https://bid.cars/lot/' + id,
}));

const server = createServer((req, res) => {
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', () => {
    if (req.url !== '/v1/run') { res.writeHead(404); res.end('not found'); return; }
    const payload = JSON.parse(body || '{}');
    const input = payload.input?.queryParams ?? payload.input?.body ?? payload.input ?? {};
    const endpoint = payload.endpoint;
    let output = null, amount = 0.01;
    if (endpoint === '/get_listing_details') {
      if (!input.lot_number) { res.writeHead(400, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'lot_number required' })); return; }
      output = { data: lot(String(input.lot_number)) }; amount = 0.02;
    } else if (endpoint === '/search_listings') {
      output = { data: { items: ended } }; amount = 0.01;
    } else if (endpoint === '/get_similar_lots') {
      output = { data: { items: [] } }; amount = 0.01;
    } else if (endpoint === '/search_used_car_listings') {
      output = { data: { items: asks } }; amount = 0.01;
    } else {
      res.writeHead(400, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'unknown endpoint ' + endpoint })); return;
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'COMPLETED', output, price: { amount }, providerResponse: { httpStatus: 200 } }));
  });
});
server.listen(4010, '127.0.0.1', () => console.log('mock monid on 4010'));
