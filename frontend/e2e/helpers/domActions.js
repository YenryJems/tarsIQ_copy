import { screen, waitFor, within } from '@testing-library/react';

async function resolveFormScope(inputLabelRegex) {
  const dialog = await waitFor(() => {
    const activeDialog = screen.queryByRole('dialog');
    if (activeDialog) {
      return activeDialog;
    }
    if (screen.queryByLabelText(inputLabelRegex)) {
      return null;
    }
    throw new Error(`Form field ${inputLabelRegex} did not appear`);
  });
  return dialog ? within(dialog) : screen;
}

export async function signInViaUi(user, { email, password }) {
  const emailInput = screen.getByLabelText(/^email(\s+or\s+username)?\*?$/i);
  const passwordInput = screen.getByLabelText(/^password/i);

  await user.clear(emailInput);
  await user.type(emailInput, email);
  await user.clear(passwordInput);
  await user.type(passwordInput, password);
  await user.click(screen.getByRole('button', { name: /^sign in$/i }));
}

export async function registerViaUi(
  user,
  { firstName, lastName, email, password, confirmPassword, agreeTerms }
) {
  await user.type(screen.getByLabelText(/first name/i), firstName);
  await user.type(screen.getByLabelText(/last name/i), lastName);
  await user.type(screen.getByLabelText(/^email(\s+address)?\*?$/i), email);
  await user.type(screen.getByLabelText(/^password/i), password);
  await user.type(
    screen.getByLabelText(/confirm password/i),
    confirmPassword ?? password
  );
  const termsCheckbox = screen.queryByRole('checkbox', { name: /terms/i });
  if (termsCheckbox) {
    const shouldAgree = agreeTerms !== false;
    if (termsCheckbox.checked !== shouldAgree) {
      await user.click(termsCheckbox);
    }
  }
  await user.click(screen.getByRole('button', { name: /create account/i }));
}

export async function signOutViaUi(user) {
  await user.click(screen.getByRole('button', { name: /account menu/i }));
  await user.click(screen.getByRole('button', { name: /sign out/i }));
}

export async function createRoomViaUi(user, { title, description }) {
  const openBtn =
    screen.queryByRole('link', {
      name: /create (a )?room|create your first room/i,
    }) ||
    (
      await screen.findAllByRole('button', {
        name: /create (a )?room|create your first room/i,
      })
    )[0];
  await user.click(openBtn);
  const scope = await resolveFormScope(/room title|room name/i);
  await user.type(scope.getByLabelText(/room title|room name/i), title);
  if (description !== undefined && description !== null && description !== '') {
    await user.type(scope.getByLabelText(/description/i), description);
  }
  await user.click(
    scope.getByRole('button', { name: /^create room$|create room as proctor/i })
  );
}

export async function joinRoomViaUi(user, joinCode) {
  const openBtn =
    screen.queryByRole('link', {
      name: /join with code|join a room/i,
    }) ||
    (
      await screen.findAllByRole('button', {
        name: /join with code|join a room/i,
      })
    )[0];
  await user.click(openBtn);
  const scope = await resolveFormScope(/join code|room code or invitation link/i);
  await user.type(
    scope.getByLabelText(/join code|room code or invitation link/i),
    joinCode
  );
  const checkBtn = scope.queryByRole('button', { name: /check invitation/i });
  if (checkBtn) {
    await user.click(checkBtn);
  }
  await user.click(
    await scope.findByRole('button', { name: /^join room$|join as test taker/i })
  );
}
