'use client';

import { createStoredSetting } from '@/shared/browser/create-stored-setting';

import {
  PROJECTS_LAYOUT_KEY,
  projectsLayoutFrom,
  type ProjectsLayout,
} from '../model/projects-layout';

export const useProjectsLayout = createStoredSetting<ProjectsLayout>(
  PROJECTS_LAYOUT_KEY,
  projectsLayoutFrom,
  String,
);
