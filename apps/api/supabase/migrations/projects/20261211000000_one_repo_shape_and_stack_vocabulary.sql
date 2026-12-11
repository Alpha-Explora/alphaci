-- Migration: 20261211000000_one_repo_shape_and_stack_vocabulary
--
-- Purpose: stored repository shapes and project types use the catalog's ids,
-- the only ones the API now reads. Repository shapes monorepo and multi-repo
-- become mono and multi. Project type ids written before the catalog keys
-- (nestjs-api, react-app and the like) become the stack key the API used to
-- derive from them: dotnet, nextjs, react, nestjs or nodejs, in that order of
-- precedence. A value that matches none of them is left as it is.
--
-- Idempotent.
UPDATE projects.provisioned_projects
   SET repo_shape = 'mono'
 WHERE repo_shape = 'monorepo';

UPDATE projects.provisioned_projects
   SET repo_shape = 'multi'
 WHERE repo_shape = 'multi-repo';

UPDATE projects.provisioned_projects
   SET project_type_id = CASE
         WHEN lower(project_type_id) LIKE '%dotnet%' THEN 'dotnet'
         WHEN lower(project_type_id) LIKE '%next%' THEN 'nextjs'
         WHEN lower(project_type_id) LIKE '%react%'
          AND lower(project_type_id) NOT LIKE '%react-native%' THEN 'react'
         WHEN lower(project_type_id) LIKE '%nest%' THEN 'nestjs'
         WHEN lower(project_type_id) LIKE '%node%' THEN 'nodejs'
         ELSE project_type_id
       END
 WHERE project_type_id IS NOT NULL
   AND btrim(project_type_id) <> ''
   AND project_type_id NOT IN (
     'nestjs', 'nodejs', 'nextjs', 'react', 'dotnet', 'react-native', 'expo'
   );
