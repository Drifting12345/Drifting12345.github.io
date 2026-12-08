// Use the public artifact ID because the runtime artifact listing can lag behind uploads.
module.exports = async ({ github, context, core }) => {
  const { data } = await github.rest.actions.listWorkflowRunArtifacts({
    ...context.repo,
    run_id: context.runId,
    per_page: 100
  });
  const artifact = data.artifacts
    .filter(item => item.name === 'github-pages' && !item.expired)
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))[0];
  if (!artifact) {
    throw new Error('No current github-pages artifact was found in this workflow run.');
  }

  const idToken = await core.getIDToken();
  core.setSecret(idToken);
  const { data: deployment } = await github.request(
    'POST /repos/{owner}/{repo}/pages/deployments',
    {
      ...context.repo,
      artifact_id: artifact.id,
      environment: 'github-pages',
      pages_build_version: context.sha,
      oidc_token: idToken
    }
  );
  const pageUrl = deployment.page_url || 'https://drifting12345.github.io/';
  core.setOutput('page_url', pageUrl.startsWith('https://') ? pageUrl : `https://${pageUrl}`);
  const deploymentId = deployment.id || context.sha;
  const finalErrors = new Set([
    'deployment_failed', 'deployment_perms_error', 'deployment_content_failed',
    'deployment_cancelled', 'deployment_lost'
  ]);

  for (let attempt = 0; attempt < 60; attempt += 1) {
    const { data: status } = await github.request(
      'GET /repos/{owner}/{repo}/pages/deployments/{deploymentId}',
      { ...context.repo, deploymentId }
    );
    if (status.status === 'succeed') {
      core.info('GitHub Pages deployment succeeded.');
      return;
    }
    if (finalErrors.has(status.status)) {
      throw new Error(`GitHub Pages deployment failed: ${status.status}`);
    }
    await new Promise(resolve => setTimeout(resolve, 5000));
  }
  throw new Error('Timed out waiting for GitHub Pages deployment.');
};
