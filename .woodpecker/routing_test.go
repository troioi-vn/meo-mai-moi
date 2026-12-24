// Run from the app root with the Woodpecker 3.21.0 source (see docs/e2e-ci.md).
package routing

import (
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"runtime"
	"strings"
	"testing"

	"github.com/stretchr/testify/require"
	"go.woodpecker-ci.org/woodpecker/v3/pipeline/frontend/builder"
	"go.woodpecker-ci.org/woodpecker/v3/pipeline/frontend/metadata"
	"go.woodpecker-ci.org/woodpecker/v3/pipeline/frontend/yaml/compiler"
	"go.woodpecker-ci.org/woodpecker/v3/pipeline/frontend/yaml/constraint"
)

func TestRouting(t *testing.T) {
	_, file, _, _ := runtime.Caller(0)
	paths, err := filepath.Glob(filepath.Join(filepath.Dir(file), "*.yml"))
	require.NoError(t, err)
	var files []*builder.YamlFile
	var secrets []compiler.Secret
	secret := regexp.MustCompile(`from_secret:\s+(\w+)`)
	for _, path := range paths {
		data, err := os.ReadFile(path)
		require.NoError(t, err)
		files = append(files, &builder.YamlFile{Name: path, Data: data})
		for _, match := range secret.FindAllSubmatch(data, -1) {
			secrets = append(secrets, compiler.Secret{Name: string(match[1]), Value: "fixture"})
		}
	}

	for _, tc := range []struct {
		event                  metadata.Event
		branch, runner, deploy string
	}{
		{"pull_request", "dev", "TEST_RUNNER", ""},
		{"pull_request", "main", "TEST_RUNNER", ""},
		{"push", "dev", "TEST_RUNNER", "deploy-dev"},
		{"push", "main", "RELEASE_RUNNER", "deploy-prod"},
		{"manual", "dev", "TEST_RUNNER", "deploy-dev"},
		{"manual", "main", "TEST_RUNNER", "deploy-prod"},
		{"push", "feature/example", "", ""},
	} {
		t.Run(string(tc.event)+"/"+tc.branch, func(t *testing.T) {
			commit := metadata.Commit{Branch: tc.branch, Ref: "refs/heads/" + tc.branch}
			if tc.event == metadata.EventPull {
				commit.Ref = "refs/pull/42/merge"
				commit.Refspec = "feature/example:" + tc.branch
			}
			b := builder.PipelineBuilder{
				Yamls: files, RepoTrusted: &metadata.TrustedConfiguration{},
				TrustedClonePlugins: []string{"woodpeckerci/plugin-git"},
				GetWorkflowMetadata: func(w *builder.Workflow) metadata.Metadata {
					return metadata.Metadata{
						Curr:     metadata.Pipeline{Event: tc.event, Commit: commit},
						Workflow: metadata.Workflow{Name: w.Name, Matrix: w.Environ},
					}
				},
			}
			if tc.event != metadata.EventPull {
				b.CompilerOptions = []compiler.Option{compiler.WithSecret(secrets...)}
			}
			items, err := b.Build()
			require.NoError(t, err)
			workflows := map[string]*builder.Item{}
			for _, item := range items {
				require.Zero(t, item.Workflow.AxisID, "matrix would rename the GitHub check")
				workflows[item.Workflow.Name] = item
			}
			if tc.runner == "" {
				require.Empty(t, items)
				return
			}
			gate := workflows["test"]
			require.NotNil(t, gate)
			require.NotEmpty(t, gate.Workflow.Environ[tc.runner])
			require.NotEqual(t, gate.Workflow.Environ["TEST_RUNNER"], gate.Workflow.Environ["RELEASE_RUNNER"])
			require.Equal(t, gate.Workflow.Environ[tc.runner], gate.Labels["hostname"])
			steps := map[string][]string{}
			stages := map[string]int{}
			for i, stage := range gate.Config.Stages {
				for _, step := range stage.Steps {
					stages[step.Name] = i
					steps[step.Name] = step.Commands
				}
			}
			if tc.runner == "RELEASE_RUNNER" {
				require.Less(t, stages["backend"], stages["frontend"])
			} else {
				require.Equal(t, stages["backend"], stages["frontend"])
			}
			require.Contains(t, steps, "postgres")
			require.Contains(t, steps, "reuse")
			checkFallback(t, steps, tc.event, tc.branch)
			if tc.deploy == "" {
				require.Len(t, items, 1)
				require.NotContains(t, steps, "notify_failure")
				return
			}
			require.Len(t, items, 2)
			deploy := workflows[tc.deploy]
			require.NotNil(t, deploy)
			if tc.deploy == "deploy-prod" {
				require.Equal(t, constraint.DependsOn{{Name: "test"}}, deploy.DependsOn)
				require.Equal(t, []string{"success"}, deploy.RunsOn)
			} else {
				require.Empty(t, deploy.DependsOn)
			}
		})
	}
}

// Run the compiled commands with a stale marker and an unavailable proof source.
func checkFallback(t *testing.T, steps map[string][]string, event metadata.Event, branch string) {
	t.Helper()
	dir := t.TempDir()
	marker := filepath.Join(dir, ".ci-reused")
	require.NoError(t, os.WriteFile(marker, nil, 0600))
	run := func(script string) string {
		cmd := exec.Command("sh", "-ec", script)
		cmd.Dir = dir
		cmd.Env = []string{"CI_PIPELINE_EVENT=" + string(event), "CI_COMMIT_BRANCH=" + branch}
		output, err := cmd.CombinedOutput()
		require.NoError(t, err, string(output))
		return string(output)
	}
	run("node() { touch attempted; return 1; }\n" + strings.Join(steps["reuse"], "\n"))
	require.NoFileExists(t, marker)
	_, err := os.Stat(filepath.Join(dir, "attempted"))
	require.Equal(t, event == metadata.EventPush && branch == "main", err == nil)
	for _, name := range []string{"deps", "backend", "frontend", "build", "smoke-server", "e2e_smoke"} {
		require.NotEmpty(t, steps[name])
		guard := steps[name][0]
		require.Contains(t, guard, ".ci-reused")
		require.Contains(t, run(guard+"\necho reached"), "reached", name)
	}
}
