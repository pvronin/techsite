import 'dotenv/config';

import { getServerContext } from '../server/db/bootstrap';
import { initializeSupplierSchema } from '../server/db/supplier-schema';
import { runDueSupplierSyncs } from '../server/services/supplier-sync';

async function main(): Promise<void> {
  const context = getServerContext();

  try {
    initializeSupplierSchema(context.db);
    const results = await runDueSupplierSyncs(
      context.db,
      context.productRepo,
      context.taxonomyRepo
    );

    const succeeded = results.filter((item) => item.success).length;
    const failed = results.length - succeeded;

    console.info(
      JSON.stringify(
        {
          checkedAt: new Date().toISOString(),
          processed: results.length,
          succeeded,
          failed,
          results,
        },
        null,
        2
      )
    );

    if (failed > 0) process.exitCode = 1;
  } finally {
    context.db.close();
  }
}

main().catch((error: unknown) => {
  console.error(
    '[supplier-sync-worker] failed:',
    error instanceof Error ? error.message : error
  );
  process.exitCode = 1;
});
