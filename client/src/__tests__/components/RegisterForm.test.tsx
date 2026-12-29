import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import {
    MemoryRouter,
    useLocation,
    useNavigate,
    useNavigationType,
} from "react-router-dom";
import RegisterForm from "../../components/Auth/RegisterForm";

const { registerMock } = vi.hoisted(() => ({
    registerMock: vi.fn(),
}));

vi.mock("../../hooks/useAuth", () => ({
    useAuth: () => ({ register: registerMock }),
}));

function LocationProbe() {
    const location = useLocation();
    const navigationType = useNavigationType();
    return (
        <p data-testid="location">
            {location.pathname}
            {location.search}
            {"|"}
            {navigationType}
        </p>
    );
}

function JumpButton() {
    const navigate = useNavigate();
    return (
        <button
            type="button"
            onClick={() => navigate("/register?step=languages")}
        >
            ir para idiomas
        </button>
    );
}

function renderForm(initialEntries: string[] = ["/register"]) {
    return render(
        <MemoryRouter initialEntries={initialEntries}>
            <RegisterForm />
            <JumpButton />
            <LocationProbe />
        </MemoryRouter>,
    );
}

const continueButton = () => screen.getByRole("button", { name: "Continuar" });

function selectOption(label: string, optionName: string) {
    fireEvent.click(screen.getByLabelText(label));
    fireEvent.click(screen.getByRole("option", { name: optionName }));
}

function fillAccountStep() {
    fireEvent.change(screen.getByLabelText("Nome"), {
        target: { value: "Ana" },
    });
    fireEvent.change(screen.getByLabelText("E-mail"), {
        target: { value: "ana@test.com" },
    });
    fireEvent.change(screen.getByLabelText("Senha"), {
        target: { value: "12345678" },
    });
}

function goToPersonalStep() {
    fillAccountStep();
    fireEvent.click(continueButton());
}

function fillPersonalStep() {
    selectOption("Gênero", "Mulher");
    fillBirthdate();
}

function fillBirthdate(day = "10", month = "05", year = "1995") {
    fireEvent.change(screen.getByLabelText("Dia"), {
        target: { value: day },
    });
    fireEvent.change(screen.getByLabelText("Mês"), {
        target: { value: month },
    });
    fireEvent.change(screen.getByLabelText("Ano"), {
        target: { value: year },
    });
}

function goToLocationStep() {
    goToPersonalStep();
    fillPersonalStep();
    fireEvent.click(continueButton());
}

function fillLocationStep() {
    selectOption("País", "Brasil");
    fireEvent.change(screen.getByLabelText("Cidade"), {
        target: { value: "São Paulo" },
    });
}

function goToLanguagesStep() {
    goToLocationStep();
    fillLocationStep();
    fireEvent.click(continueButton());
}

function clickCreateAccount() {
    fireEvent.click(screen.getByRole("button", { name: "Criar conta" }));
}

describe("RegisterForm", () => {
    beforeEach(() => {
        registerMock.mockReset();
        registerMock.mockResolvedValue({ message: "ok" });
    });

it("avança as quatro etapas e envia todos os dados no cadastro", async () => {
        renderForm();

        expect(screen.getByText("Etapa 1 de 4")).toBeInTheDocument();

        fillAccountStep();
        fireEvent.click(continueButton());
        expect(screen.getByText("Etapa 2 de 4")).toBeInTheDocument();

        fillPersonalStep();
        fireEvent.click(continueButton());
        expect(screen.getByText("Etapa 3 de 4")).toBeInTheDocument();

        fillLocationStep();
        fireEvent.click(continueButton());
        expect(screen.getByText("Etapa 4 de 4")).toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: /Português/ }));
        fireEvent.click(screen.getByRole("checkbox"));
        clickCreateAccount();

        await waitFor(() =>
            expect(registerMock).toHaveBeenCalledWith({
                name: "Ana",
                email: "ana@test.com",
                password: "12345678",
                gender: "woman",
                birthdate: "1995-05-10",
                country: "BR",
                city: "São Paulo",
                languages: ["pt"],
                languageLevels: { pt: "fluent" },
            }),
        );
    }, 15_000);

    it("não avança com email inválido", () => {
        renderForm();

        fillAccountStep();
        fireEvent.change(screen.getByLabelText("E-mail"), {
            target: { value: "nao-e-email" },
        });
        fireEvent.click(continueButton());

        expect(screen.getByText("Email inválido.")).toBeInTheDocument();
        expect(screen.getByText("Etapa 1 de 4")).toBeInTheDocument();
        expect(registerMock).not.toHaveBeenCalled();
    });

    it("exige gênero na etapa sobre você", () => {
        renderForm();

        goToPersonalStep();
        fireEvent.click(continueButton());

        expect(screen.getByText("Selecione seu gênero.")).toBeInTheDocument();
        expect(screen.getByText("Etapa 2 de 4")).toBeInTheDocument();
        expect(registerMock).not.toHaveBeenCalled();
    });

    it("bloqueia o cadastro de menor de 18 anos", () => {
        const year = new Date().getUTCFullYear() - 10;
        renderForm();

        goToPersonalStep();
        selectOption("Gênero", "Mulher");
        fillBirthdate("01", "01", String(year));
        fireEvent.click(continueButton());

        expect(
            screen.getByText("É necessário ter pelo menos 18 anos."),
        ).toBeInTheDocument();
        expect(screen.getByText("Etapa 2 de 4")).toBeInTheDocument();
        expect(registerMock).not.toHaveBeenCalled();
    });

    it("exige país e cidade na etapa de localização", () => {
        renderForm();

        goToLocationStep();
        fireEvent.click(continueButton());
        expect(screen.getByText("Selecione seu país.")).toBeInTheDocument();
        expect(screen.getByText("Etapa 3 de 4")).toBeInTheDocument();

        selectOption("País", "Brasil");
        fireEvent.click(continueButton());
        expect(screen.getByText("Informe sua cidade.")).toBeInTheDocument();
        expect(screen.getByText("Etapa 3 de 4")).toBeInTheDocument();
        expect(registerMock).not.toHaveBeenCalled();
    });

    it("exige pelo menos um idioma", () => {
        renderForm();

        goToLanguagesStep();
        fireEvent.click(screen.getByRole("checkbox"));
        clickCreateAccount();

        expect(
            screen.getByText("Selecione pelo menos um idioma."),
        ).toBeInTheDocument();
        expect(registerMock).not.toHaveBeenCalled();
    });

    it("usa bandeira SVG no seletor de idiomas", async () => {
        renderForm();

        goToLanguagesStep();
        const portuguese = screen.getByRole("button", { name: /Português/ });

        expect(portuguese).not.toHaveTextContent("🇧🇷");
        await waitFor(() =>
            expect(portuguese.querySelector("svg")).not.toBeNull(),
        );
    });

    it("só habilita a criação após aceitar os termos", () => {
        renderForm();

        goToLanguagesStep();
        fireEvent.click(screen.getByRole("button", { name: /Português/ }));

        expect(screen.getByRole("button", { name: "Criar conta" })).toBeDisabled();

        fireEvent.click(screen.getByRole("checkbox"));

        expect(
            screen.getByRole("button", { name: "Criar conta" }),
        ).toBeEnabled();
    });

    it("primeiro idioma adicionado usa nível fluente por padrão", async () => {
        renderForm();

        goToLanguagesStep();
        fireEvent.click(screen.getByRole("button", { name: /Português/ }));
        fireEvent.click(screen.getByRole("checkbox"));
        clickCreateAccount();

        await waitFor(() =>
            expect(registerMock).toHaveBeenCalledWith(
                expect.objectContaining({
                    languages: ["pt"],
                    languageLevels: { pt: "fluent" },
                }),
            ),
        );
    });

    it("idiomas subsequentes usam nível intermediário por padrão", async () => {
        renderForm();

        goToLanguagesStep();
        
        // Adiciona o primeiro idioma
        fireEvent.click(screen.getByRole("button", { name: /Português/ }));
        
        // Adiciona o segundo idioma
        fireEvent.click(screen.getByRole("button", { name: /Inglês/ }));
        
        fireEvent.click(screen.getByRole("checkbox"));
        clickCreateAccount();

        await waitFor(() =>
            expect(registerMock).toHaveBeenCalledWith(
                expect.objectContaining({
                    languages: ["pt", "en"],
                    languageLevels: { pt: "fluent", en: "intermediate" },
                }),
            ),
        );
    }, 15_000);

    it("volta de etapa preservando os dados preenchidos", () => {
        renderForm();

        fillAccountStep();
        fireEvent.click(continueButton());
        expect(screen.getByLabelText("Gênero")).toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: "Voltar" }));

        expect(screen.getByLabelText("Nome")).toHaveValue("Ana");
        expect(screen.getByLabelText("E-mail")).toHaveValue("ana@test.com");
        expect(screen.getByText("Etapa 1 de 4")).toBeInTheDocument();
    });

    it("expõe o progresso acessível e não oferece voltar na primeira etapa", () => {
        renderForm();

        const progress = screen.getByRole("progressbar", {
            name: "Progresso do cadastro",
        });
        expect(progress).toHaveAttribute("aria-valuenow", "1");
        expect(progress).toHaveAttribute("aria-valuemax", "4");
        expect(
            screen.queryByRole("button", { name: "Voltar" }),
        ).not.toBeInTheDocument();

        fillAccountStep();
        fireEvent.click(continueButton());

        expect(
            screen.getByRole("progressbar", {
                name: "Progresso do cadastro",
            }),
        ).toHaveAttribute("aria-valuenow", "2");
        expect(
            screen.getByRole("button", { name: "Voltar" }),
        ).toBeInTheDocument();
    });

    it("deriva a etapa da URL e avança com push", () => {
        renderForm();
        expect(screen.getByTestId("location")).toHaveTextContent(
            "/register|POP",
        );

        fillAccountStep();
        fireEvent.click(continueButton());

        expect(screen.getByTestId("location")).toHaveTextContent(
            "/register?step=about|PUSH",
        );
        expect(screen.getByText("Etapa 2 de 4")).toBeInTheDocument();
    });

    it("volta pela história para a etapa anterior", () => {
        renderForm();
        fillAccountStep();
        fireEvent.click(continueButton());
        expect(screen.getByText("Etapa 2 de 4")).toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: "Voltar" }));

        expect(screen.getByTestId("location")).toHaveTextContent("/register|POP");
        expect(screen.getByLabelText("Nome")).toHaveValue("Ana");
    });

    it("canonicaliza ?step=account para /register com replace", async () => {
        renderForm(["/register?step=account"]);

        await waitFor(() =>
            expect(screen.getByTestId("location")).toHaveTextContent(
                "/register|REPLACE",
            ),
        );
        expect(screen.getByText("Etapa 1 de 4")).toBeInTheDocument();
    });

    it("redireciona etapa direta sem dados para a primeira etapa incompleta", async () => {
        renderForm(["/register?step=languages"]);

        await waitFor(() =>
            expect(screen.getByTestId("location")).toHaveTextContent(
                "/register|REPLACE",
            ),
        );
        expect(screen.getByText("Etapa 1 de 4")).toBeInTheDocument();
    });

    it("normaliza etapa desconhecida para a primeira etapa incompleta", async () => {
        renderForm(["/register?step=unknown"]);

        await waitFor(() =>
            expect(screen.getByTestId("location")).toHaveTextContent(
                "/register|REPLACE",
            ),
        );
        expect(screen.getByText("Etapa 1 de 4")).toBeInTheDocument();
    });

    it("protege etapas posteriores quando dados anteriores estão incompletos", async () => {
        renderForm();
        fillAccountStep();
        fireEvent.click(continueButton());
        expect(screen.getByText("Etapa 2 de 4")).toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: "ir para idiomas" }));

        await waitFor(() =>
            expect(screen.getByTestId("location")).toHaveTextContent(
                "/register?step=about|REPLACE",
            ),
        );
        expect(screen.getByText("Etapa 2 de 4")).toBeInTheDocument();
    });

    it("substitui a etapa quando dados anteriores foram invalidados", async () => {
        renderForm();
        fillAccountStep();
        fireEvent.click(continueButton());
        expect(screen.getByText("Etapa 2 de 4")).toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
        expect(screen.getByText("Etapa 1 de 4")).toBeInTheDocument();
        fireEvent.change(screen.getByLabelText("Nome"), {
            target: { value: "" },
        });

        fireEvent.click(screen.getByRole("button", { name: "ir para idiomas" }));

        await waitFor(() =>
            expect(screen.getByTestId("location")).toHaveTextContent(
                "/register|REPLACE",
            ),
        );
        expect(screen.getByText("Etapa 1 de 4")).toBeInTheDocument();
    });

    it("foca o título ao mudar de etapa pela URL, mas não no carregamento inicial", () => {
        renderForm();
        const initialHeading = screen.getByRole("heading", {
            name: "Sua conta",
        });
        expect(document.activeElement).not.toBe(initialHeading);

        fillAccountStep();
        fireEvent.click(continueButton());

        expect(
            screen.getByRole("heading", { name: "Sobre você" }),
        ).toHaveFocus();
    });

    it("com token substitui a rota por /chat", async () => {
        registerMock.mockResolvedValueOnce({ token: "jwt-token" });
        renderForm();
        goToLanguagesStep();
        fireEvent.click(screen.getByRole("button", { name: /Português/ }));
        fireEvent.click(screen.getByRole("checkbox"));
        clickCreateAccount();

        await waitFor(() =>
            expect(screen.getByTestId("location")).toHaveTextContent(
                "/chat|REPLACE",
            ),
        );
    });

    it("sem token mostra confirmação terminal com link de login e sem formulário", async () => {
        const setItem = vi.spyOn(Storage.prototype, "setItem");
        const sessionSetItem = vi.spyOn(
            window.sessionStorage,
            "setItem",
        );
        registerMock.mockResolvedValueOnce({
            message: "Enviamos um link de confirmação.",
        });
        renderForm();
        goToLanguagesStep();
        fireEvent.click(screen.getByRole("button", { name: /Português/ }));
        fireEvent.click(screen.getByRole("checkbox"));
        clickCreateAccount();

        expect(
            await screen.findByRole("heading", {
                name: "Verifique seu email",
            }),
        ).toBeInTheDocument();
        expect(
            screen.getByText("Enviamos um link de confirmação."),
        ).toBeInTheDocument();
        expect(screen.getByText("ana@test.com")).toBeInTheDocument();
        expect(
            screen.getByRole("link", { name: "Ir para o login" }),
        ).toHaveAttribute("href", "/login");
        expect(
            screen.queryByRole("button", { name: "Criar conta" }),
        ).not.toBeInTheDocument();
        expect(screen.queryByLabelText("Nome")).not.toBeInTheDocument();
        await waitFor(() =>
            expect(screen.getByTestId("location")).toHaveTextContent(
                "/register|REPLACE",
            ),
        );
        expect(setItem).not.toHaveBeenCalled();
        expect(sessionSetItem).not.toHaveBeenCalled();
        setItem.mockRestore();
        sessionSetItem.mockRestore();
    });
});

