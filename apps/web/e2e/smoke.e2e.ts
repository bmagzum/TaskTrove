import { test, expect, type Page } from "@playwright/test"
import fs from "fs/promises"
import path from "path"

const dataFilePath = path.resolve("data/data.json")
const tutorialDataPath = path.resolve("lib/constants/tutorial-data.json")
const backupPath = path.resolve("data/data.json.smoke-backup")

const TEST_PASSWORD = "SmokeTestPassword123!"

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath)
    return true
  } catch {
    return false
  }
}

async function initializeAndSignIn(page: Page): Promise<void> {
  await page.goto("/signin")

  await page.getByPlaceholder("Create Password").fill(TEST_PASSWORD)
  await page.getByPlaceholder("Confirm Password").fill(TEST_PASSWORD)
  await page.getByRole("button", { name: "Initialize" }).click()

  await expect(page.getByRole("button", { name: "Sign In" })).toBeVisible()
  await page.getByLabel("Password").fill(TEST_PASSWORD)

  const signInResponsePromise = page.waitForResponse((response) =>
    response.url().includes("/api/auth/callback/credentials"),
  )
  await page.getByRole("button", { name: "Sign In" }).click()
  const signInResponse = await signInResponsePromise
  await signInResponse.text()

  await expect(page).not.toHaveURL(/\/signin$/)
}

test.beforeAll(async () => {
  if (await fileExists(dataFilePath)) {
    await fs.copyFile(dataFilePath, backupPath)
  }
})

test.beforeEach(async () => {
  const tutorialData = await fs.readFile(tutorialDataPath, "utf-8")
  await fs.mkdir(path.dirname(dataFilePath), { recursive: true })
  await fs.writeFile(dataFilePath, tutorialData)
})

test.afterAll(async () => {
  if (await fileExists(backupPath)) {
    await fs.copyFile(backupPath, dataFilePath)
    await fs.unlink(backupPath)
  }
})

test("smoke: sign in, create task with description and notes, persist across reload, and complete", async ({
  page,
}) => {
  const pageErrors: string[] = []
  const serverErrors: string[] = []

  page.on("pageerror", (error: Error) => {
    pageErrors.push(error.message)
  })
  page.on("response", (response) => {
    if (response.url().includes("/api/") && response.status() >= 500) {
      serverErrors.push(`${response.status()} ${response.url()}`)
    }
  })

  await initializeAndSignIn(page)

  // Open Quick Add from the toolbar
  const addTaskButton = page.getByRole("button", { name: "Add Task" })
  await expect(addTaskButton).toBeVisible()
  await addTaskButton.click()

  const dialog = page.getByRole("dialog")
  await expect(dialog).toBeVisible()

  const taskTitle = "Smoke test task"
  const taskDescription = "Short plain summary"
  const taskNotes = "Detailed **markdown** notes"

  await dialog
    .getByRole("combobox", { name: "Quick add task input with natural language parsing" })
    .fill(taskTitle)
  await dialog.getByPlaceholder("Description").fill(taskDescription)
  await dialog.getByPlaceholder("Notes (Markdown & images)...").fill(taskNotes)

  const createResponsePromise = page.waitForResponse(
    (response) =>
      response.url().includes("/api/v1/tasks") && response.request().method() === "POST",
  )
  await dialog.getByRole("button", { name: "Add task" }).click()
  const createResponse = await createResponsePromise
  expect(createResponse.ok()).toBe(true)

  // Task appears in the main list with plain description
  await expect(page.getByText(taskTitle)).toBeVisible()
  await expect(page.getByText(taskDescription)).toBeVisible()

  // Reload to verify persistence in data.json
  await page.reload()
  await expect(page.getByText(taskTitle)).toBeVisible()
  await expect(page.getByText(taskDescription)).toBeVisible()

  // Verify the task's persisted notes via API (black-box persistence check)
  const tasksResponse = await page.request.get("/api/v1/tasks")
  expect(tasksResponse.ok()).toBe(true)
  const tasksPayload: unknown = await tasksResponse.json()
  const serialized = JSON.stringify(tasksPayload)
  expect(serialized).toContain(taskTitle)
  expect(serialized).toContain(taskDescription)
  expect(serialized).toContain(taskNotes)

  // Ensure zero runtime crashes or 5xx API failures during the journey
  expect(pageErrors).toEqual([])
  expect(serverErrors).toEqual([])
})
