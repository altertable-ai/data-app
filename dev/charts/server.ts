import legends from '@/dev/charts/chart-legends.html';
import charts from '@/dev/charts/charts.html';
import heavyCharts from '@/dev/charts/heavy-charts.html';
import { serveSite } from '@/dev/serve-site';

serveSite({
  name: 'Charts',
  port: 27428,
  pages: { '/': charts, '/legends': legends, '/heavy': heavyCharts },
});
