import { GenericContainer, Wait } from 'testcontainers';

import { seedStatements } from '@/tests/fixtures/commerce-seed';
import {
  starterMockImage,
  starterSeedStatements,
} from '@/tests/fixtures/starter-mock';

const apiPort = 15000;

/** Start a Docker-backed Altertable API seeded with fictional sample data. */
export async function startSqlMock() {
  const container = await new GenericContainer(starterMockImage)
    .withEnvironment({ ALTERTABLE_MOCK_USERS: 'dev:dev' })
    .withExposedPorts(apiPort)
    .withWaitStrategy(Wait.forListeningPorts())
    .start()
    .catch(error => {
      console.error('Could not start the SQL mock. Is Docker running?');
      throw error;
    });
  const url = `http://${container.getHost()}:${container.getMappedPort(apiPort)}`;
  try {
    await seed(url);
  } catch (error) {
    await container.stop();
    throw error;
  }

  return {
    environment: {
      ALTERTABLE_API_BASE: url,
      ALTERTABLE_LAKEHOUSE_USERNAME: 'dev',
      ALTERTABLE_LAKEHOUSE_PASSWORD: 'dev',
      // A CLI proxy would take precedence over the mock.
      ALTERTABLE_DATA_PROXY_URL: '',
    },
    async stop() {
      await container.stop();
    },
  };
}

async function seed(url: string) {
  for (const statement of [...seedStatements, ...starterSeedStatements]) {
    const response = await fetch(`${url}/query`, {
      method: 'POST',
      headers: {
        authorization: `Basic ${btoa('dev:dev')}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ statement }),
    });
    const body = await response.text();
    // The mock reports SQL errors as an NDJSON line in a successful response.
    if (!response.ok || body.includes('\n{"error":'))
      throw new Error(`Seeding failed for ${statement}: ${body}`);
  }
}
