import { expect } from '@playwright/test'

export async function verifyEvidence(page, scenario) {
  if (scenario === 'editor-completion')
    return (await import('./editor-completion.mjs')).verifyEditorCompletion(page)
  if (scenario === 'visual-feedback')
    return (await import('./visual-feedback.mjs')).verifyVisualFeedback(page)
  if (scenario === 'settings-strip')
    return (await import('./settings-strip.mjs')).verifySettingsStrip(page)
  if (scenario.startsWith('store')) return (await import('./store.mjs')).verifyStore(page, scenario)
  if (scenario === 'first-run') {
    // A first launch opens one chat and nothing else: no browser, no terminal.
    await expect(page.getByRole('tab', { name: 'Chat', exact: true })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    await expect(page.getByRole('textbox', { name: 'Message', exact: true })).toBeVisible()
    await expect(page.getByRole('combobox', { name: 'Browser address', exact: true })).toBeHidden()
    await expect(page.locator('[data-slot="terminal-pane"]')).toHaveCount(0)
    return
  }
  if (scenario === 'browser-preview') {
    const preview = page.frameLocator('iframe[title^="http://127.0.0.1:5160"]')
    await expect(preview.getByText('Ready for review', { exact: true })).toBeVisible()
    await expect(preview.getByRole('checkbox', { name: 'Review the changes' })).toBeChecked()
    await expect(preview.getByRole('checkbox', { name: 'Check the mobile layout' })).toBeChecked()
    await expect(preview.getByRole('checkbox', { name: 'Publish release notes' })).not.toBeChecked()
    await expect(page.getByRole('textbox', { name: 'Message', exact: true }).last()).toBeVisible()
    await expect(page.getByRole('button', { name: 'Visual Feedback', exact: true })).toBeVisible()
  } else if (scenario === 'palette') {
    await expect(page.getByRole('option').first()).toBeVisible()
    await expect(page.getByRole('dialog').getByRole('combobox')).toHaveValue('terminal')
  } else if (scenario === 'terminal-error') {
    const exited = page.locator('[data-slot="terminal-pane"][data-terminal-exited="true"]')
    const terminalTab = page.getByRole('tab', { name: /^Terminal/ })
    await expect(exited).toBeVisible()
    await expect(page.locator('.xterm-screen')).toContainText(
      'Error: release configuration is missing',
    )
    await expect(page.getByRole('status').filter({ hasText: /Process exited/ })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Restart terminal', exact: true })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Close terminal', exact: true })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /^Split\b/ })).toHaveCount(0)
    // The workspace poll must not remove the evidence after the next registry snapshot.
    await page.waitForTimeout(21_000)
    await expect(exited).toBeVisible()
    await expect(page.locator('.xterm-screen')).toContainText(
      'Error: release configuration is missing',
    )
    // Reopen after the server's 30-second final-screen archive has expired.
    await page.waitForTimeout(11_000)
    await terminalTab.click({ button: 'right' })
    await page.getByRole('menuitem', { name: 'Close', exact: true }).click()
    await page.keyboard.press('Meta+Shift+T')
    await expect(exited).toBeVisible()
    await expect(page.locator('.xterm-screen')).toContainText(
      'Error: release configuration is missing',
    )
    await terminalTab.click({ button: 'right' })
    await expect(page.getByRole('menuitem', { name: /^Split\b/ })).toHaveCount(0)
    await page.getByRole('menuitem', { name: 'Restart terminal', exact: true }).click()
    await expect(exited).toHaveCount(0)
    const input = page.getByRole('textbox', { name: 'Terminal input' })
    await input.fill('exit')
    await input.press('Enter')
    await expect(page.getByRole('tab', { name: /^Terminal/ })).toHaveCount(0)
    // The capture shows retained output and the tab menu where Restart now lives.
    await page.getByRole('button', { name: 'Terminal', exact: true }).click()
    await input.fill('printf "Error: release configuration is missing\\n"; exit 17')
    await input.press('Enter')
    await expect(exited).toBeVisible()
    await page.getByRole('button', { name: 'Maximize panel', exact: true }).first().click()
    await terminalTab.click({ button: 'right' })
    await expect(
      page.getByRole('menuitem', { name: 'Restart terminal', exact: true }),
    ).toBeVisible()
    await expect(page.getByRole('menuitem', { name: /^Split\b/ })).toHaveCount(0)
  } else if (scenario === 'editor') {
    await expect(page.getByRole('textbox', { name: 'Terminal input' })).toBeVisible()
    await expect(page.getByText(/2 pass/).first()).toBeVisible()
    await expect(page.getByRole('tab', { name: 'release.ts', exact: true })).toBeVisible()
  }
  await expect(
    page
      .getByText(/^(Loading pages…|Loading models…|Opening editor|Rendering conversation)$/)
      .first(),
  ).toHaveCount(0)
  await expect(page.locator('[aria-busy="true"]:visible')).toHaveCount(0)
}
