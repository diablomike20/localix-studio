import { Palette } from 'lucide-react'
import { defineSettingsSurface } from '../model/defineSettingsSurface'

export default defineSettingsSurface({
  tab: 'preferences',
  title: 'Preferences',
  description: 'Open theme, typography, workspace, and notification preferences',
  keywords: ['theme', 'font', 'rail', 'recent', 'notifications'],
  Icon: Palette,
})
