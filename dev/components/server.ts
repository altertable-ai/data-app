import components from '@/dev/components/components.html';
import layout from '@/dev/components/layout.html';
import loading from '@/dev/components/loading.html';
import styleStress from '@/dev/components/style-stress.html';
import { serveSite } from '@/dev/serve-site';

serveSite({
  name: 'Components',
  port: 27418,
  pages: {
    '/': components,
    '/layout': layout,
    '/loading': loading,
    '/style-stress': styleStress,
  },
});
