# Project readers

[Native](native-project.mjs) reads an XcodeGen manifest. [Web](web-project.mjs) reads a registered web folder. Both use [local file checks](../local-files.mjs). Add discovery rules in [workspace setup](../workspace.mjs) and verify preview, selection, reload and routing in [the browser test](../onboarding.test.mjs). Never run workspace scripts during discovery.
