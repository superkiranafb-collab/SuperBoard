SuperBoard Attendance Mobile Hotfix

Based on the latest main commit 81e607a. Contains only two source files.

Install safely with GitHub Desktop:
1. Fetch origin. Create a NEW branch from the latest main, named attendance-mobile-fix.
2. Open Repository > Show in Explorer. Extract this ZIP into the repository folder, preserving paths and replacing those two files.
3. In GitHub Desktop review the two changed files, commit them on attendance-mobile-fix, and Push origin.
4. Open a pull request from attendance-mobile-fix to main. Wait for the Vercel Preview to be Ready, test on a phone, then merge.
5. Vercel will deploy the merged main branch to Production.

Fixes included: mobile dialog can scroll; controls are larger and easier to tap; employee self-mark failures show a readable error and loading state; opening the team register closes the blocking dialog and leaves a small reminder banner until attendance is completed.
