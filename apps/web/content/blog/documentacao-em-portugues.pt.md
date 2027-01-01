# Documentação em português: quando o guia fala a língua de quem constrói

Meta description (148 caracteres): O que muda quando a documentação de uma ferramenta de dev é escrita em português, o que continua em inglês e como escrever guias que se leem sem esforço.

Slug: documentacao-em-portugues
Data de publicação: 2026-12-07

## Tudo começa com uma página em inglês às onze da noite

Imagina que você está cansado, o projeto trava e a resposta está numa página técnica em inglês. Você lê, relê, traduz uma frase de cabeça e perde o fio da explicação.

Não é falta de inglês. É que, no meio de um problema, cada pequeno esforço a mais custa caro. Um guia na sua língua tira esse esforço do caminho.

## O que a língua muda na documentação

- **Velocidade de leitura.** Você entende a explicação no primeiro passe.
- **Quem chega.** Quem está começando e ainda não domina o inglês técnico entra pela porta da frente.
- **Confiança.** Entender o guia por inteiro dá mais segurança para seguir os passos.
- **Compartilhamento.** Passar um guia para um colega do time fica mais simples.

## O que continua em inglês

Documentação em português não é tradução de tudo. Algumas coisas ficam como estão, e fazem bem:

- nomes de comandos, flags e arquivos, porque você vai digitá-los;
- mensagens de erro, para quem for pesquisar o erro depois;
- termos que a comunidade usa em inglês, como build, deploy e lint.

O truque é manter o código e os termos fixos e traduzir a explicação em volta.

## Como escrever um guia que se lê sem esforço

1. **Comece pelo resultado.** Diga o que a pessoa terá no fim antes de listar os passos.
2. **Um passo por vez.** Cada passo, uma ação e um comando.
3. **Mostre a saída esperada.** Quem executa precisa saber que deu certo.
4. **Explique o porquê em uma frase.** Sem isso o guia vira receita sem entendimento.
5. **Mantenha os termos iguais.** Se você chama algo de "stack" na primeira página, chame assim em todas.

## Um exemplo

O Kubo é uma CLI pública para quem escreve TypeScript. As documentações dele são guias em português, e o site também fala em português, como o botão "Montar minha stack" e o título "Pare de montar. Comece a publicar."

O comando recomendado no README é:

```bash
bun create kubojs@latest
```

## Um bom teste para o seu guia

Peça a alguém que nunca viu o projeto para seguir o guia em voz alta, sem você por perto. Observe onde a pessoa hesita:

- Se ela pergunta "isso é um comando ou uma explicação?", a separação visual está fraca.
- Se ela não sabe se terminou, falta a saída esperada.
- Se ela volta duas vezes ao mesmo parágrafo, o parágrafo faz coisa demais.

Cada hesitação é uma melhoria barata. Uma hora de teste com uma pessoa vale mais do que dez revisões sozinho.

## Armadilhas comuns

- **Traduzir o nome de um comando.** Quem for digitar precisa do nome original.
- **Misturar duas línguas na mesma frase sem critério.** Escolha o que fica fixo e mantenha.
- **Deixar o guia envelhecer.** Documentação desatualizada em qualquer língua atrapalha.
- **Esquecer quem escreve a busca.** Alguém vai procurar o erro em inglês. Deixe a mensagem de erro no texto.
- **Tratar a tradução como um fim.** O guia bom também é bem organizado.

## Checklist

- O guia começa pelo resultado?
- Cada passo tem um comando e a saída esperada?
- Os nomes de comandos e flags estão no original?
- Os termos são os mesmos do começo ao fim?
- A mensagem de erro aparece no texto, para quem pesquisar?

## Fechando

Escrever documentação na língua de quem constrói é uma forma de respeito pelo tempo da pessoa. O código fica como é, e a explicação passa a falar com quem está do outro lado.

## Para ler mais

- [Você provavelmente não precisa de useEffect](https://albuquerquesz.com/article/voce-nao-precisa-de-useeffect)
- [Quando usar Zustand: um critério para decidir antes de instalar](https://albuquerquesz.com/article/quando-usar-zustand)
