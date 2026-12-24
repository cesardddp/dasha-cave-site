# Makefile for Dasha Cave Security Tests
# Run: make test-security
#      make test-headers
#      make test-rate
#      make test-enum
#      make test-session

.PHONY: test-security test-headers test-rate test-enum test-session help

# Variavel de site padrao (pode ser sobrescrita com SITE=http://seu-dominio.com)
SITE ?= http://localhost:3000

test-security: test-headers test-rate test-enum test-session ## Executa todos os testes de seguranca

test-headers: ## Verifica headers de seguranca (HSTS, CSP, X-Frame, etc.)
	@echo "=== Testando headers em $(SITE)/blog ==="
	@curl -sSI "$(SITE)/blog" 2>/dev/null | grep -iE '^(strict-transport|x-frame|x-content-type|referrer-policy|content-security)' || echo "Headers nao encontrados ou conexao falhou"

test-rate: ## testa rate limiting de login e registro
	@echo "=== Testando rate limiting em $(SITE) ==="
	@echo "- 15 tentativas login erradas:"
	@for i in $$(seq 1 15); do curl -sS -o /dev/null -w '%{http_code}\n' --max-time 10 -X POST "$(SITE)/api/auth/login" -H 'content-type: application/json' -d '{"email":"probe@example.com","password":"senhaerrada123"}'; done | grep -c '^429$$' && echo "429 bloqueios detectados (rate limiting OK)" || echo "Poucos 429 - verificar configuracao"
	@echo "- 3 cadastros seguidos:"
	@for i in 1 2 3; do curl -sS -o /dev/null -w '%{http_code}\n' --max-time 10 -X POST "$(SITE)/api/auth/register" -H 'content-type: application/json' -d "{\"name\":\"Flood $$i\",\"email\":\"flood$$i-$$(date +%s)@example.com\",\"password\":\"SenhaForte123\"}"; done

test-enum: ## testa prevenção de user enumeration (timing attack)
	@echo "=== Testando user enumeration em $(SITE) ==="
	@python3 -c 'import sys; a=sys.argv[1].split(); b=sys.argv[2].split(); diff=abs(float(a[1])-float(b[1])); print(f"Email existente: HTTP {a[0]}, {a[1]}s"); print(f"Email nao existente: HTTP {b[0]}, {b[1]}s"); print(f"Diferenca: {diff:.2f}s"); sys.exit(0 if a[0] == b[0] and diff < 0.5 else 1)' "$$(curl -sS -o /dev/null -w '%{http_code} %{time_total}' --max-time 10 -X POST "$(SITE)/api/auth/forgot-password" -H 'content-type: application/json' -d '{"email":"user@example.com"}')" "$$(curl -sS -o /dev/null -w '%{http_code} %{time_total}' --max-time 10 -X POST "$(SITE)/api/auth/forgot-password" -H 'content-type: application/json' -d '{"email":"naoexiste-xyz@example.com"}')"
	@echo "---"

test-session: ## testa gerenciamento de sessao (login/logout)
	@echo "=== Testando sessao em $(SITE) ==="
	@echo "Login attempt:"
	@curl -sS -o /dev/null -w "%{http_code}" --max-time 10 -X POST "$(SITE)/api/auth/login" -H 'content-type: application/json' -d '{"email":"user@example.com","password":"teste123"}'
	@echo ""
	@echo "Me endpoint (sem cookie):"
	@curl -sS -o /dev/null -w "%{http_code}" --max-time 10 -H "Cookie: nuxt-auth-session=invalid" "$(SITE)/api/auth/me"
	@echo ""

help: ## Mostra esta ajuda
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | sort | awk -F ':.*?## ' '{printf "\033[36m%-20s\033[0m %s\n", $$1, $$2}'
