import { expect, test } from '@playwright/test';

// Pulado: exige login com Google. Como habilitar em docs/api/scripts.md#e2elancar-parceladospects
test.skip(
  'lanca uma compra parcelada e ela aparece nos meses seguintes',
  async ({ page }) => {
    await page.goto('/despesas?competencia=2026-08');

    await page.getByPlaceholder('Descrição').fill('fone bluetooth');
    await page.locator('input[name="dataCompra"]').fill('2026-08-01');
    await page.locator('input[name="numeroParcelas"]').fill('5');
    await page.getByPlaceholder('0,00').fill('327,87');
    await page.getByRole('button', { name: 'Adicionar' }).click();

    await expect(page.getByText('fone bluetooth')).toBeVisible();
    await expect(page.getByText('1/5')).toBeVisible();

    await page.goto('/despesas?competencia=2026-12');
    await expect(page.getByText('fone bluetooth')).toBeVisible();
    await expect(page.getByText('5/5')).toBeVisible();
  },
);
