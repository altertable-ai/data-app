import charts from '@/dev/charts/charts.html';
import heavyCharts from '@/dev/charts/heavy.html';
import legends from '@/dev/charts/legends.html';
import { serveSite } from '@/dev/serve-site';

serveSite({
  name: 'Charts',
  port: 27428,
  pages: { '/': charts, '/legends': legends, '/heavy': heavyCharts },
});
