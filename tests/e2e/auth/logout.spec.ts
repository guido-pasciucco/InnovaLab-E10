import { expect, test } from "../fixtures";

test("signing out from the flow 1 shell ends the session", async ({ authedPage }) => {
  // Arrange
  await authedPage.goto("/supplies");
  const secondTab = await authedPage.context().newPage();
  await secondTab.goto("/supplies");
  await expect(secondTab).toHaveURL("/supplies");

  // Act
  await authedPage.getByRole("button", { name: "Cerrar sesión" }).click();

  // Assert: back on /login, and the protected page now bounces there too,
  // including after reload, browser history navigation and in another tab.
  await expect(authedPage).toHaveURL("/login");
  await authedPage.goto("/supplies");
  await expect(authedPage).toHaveURL("/login");
  await authedPage.reload();
  await expect(authedPage).toHaveURL("/login");
  await authedPage.goBack();
  await expect(authedPage).toHaveURL("/login");

  await secondTab.reload();
  await expect(secondTab).toHaveURL("/login");
});
