import { Folder } from 'lucide-react'
import { defineSettingsSurface } from '../model/defineSettingsSurface'

export default defineSettingsSurface({
  tab: 'project',
  title: 'Project settings',
  description: 'Choose a project and edit its name',
  keywords: ['project', 'folder', 'name'],
  Icon: Folder,
})
