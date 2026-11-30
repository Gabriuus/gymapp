export interface HelpSection {
  id: string;
  title: string;
  items: string[];
}

/** Guia curto do app (spec §16.3), embutido para funcionar offline. */
export const HELP_SECTIONS: HelpSection[] = [
  {
    id: 'treino',
    title: 'Começar e registrar um treino',
    items: [
      'Na aba Treino, comece um treino vazio ou toque numa rotina para usar os exercícios e alvos dela.',
      'Os números em cinza são a dica: o que você fez da última vez ou o alvo da rotina. Toque no ✓ para concluir a série com esses valores.',
      'Toque no número da série para marcar aquecimento (A), drop set (D) ou falha (F).',
      'Ao concluir uma série, o descanso começa sozinho. Use −15 s, +15 s ou Pular na barra de descanso.',
      'Toque em Finalizar para salvar. Um treino sem séries concluídas pode ser descartado.',
    ],
  },
  {
    id: 'rotinas',
    title: 'Rotinas',
    items: [
      'Crie rotinas na aba Treino com os exercícios, as séries e os alvos de peso e repetições.',
      'Nas repetições, escreva um número (10) ou uma faixa (8-12). No treino, a faixa aparece como dica.',
      'Use Anotações para recados da rotina inteira e Instrução para dicas de cada exercício: as duas aparecem no treino.',
      'Agrupe exercícios em supersérie com o botão de agrupar com o próximo.',
    ],
  },
  {
    id: 'historico',
    title: 'Histórico e exercícios',
    items: [
      'No Histórico, abra um treino para ver os detalhes, editar, salvar como rotina ou excluir.',
      'Em Exercícios, cada exercício mostra recordes, gráfico de progresso e as últimas sessões.',
      'Em Minha nota, deixe um lembrete fixo (ex.: banco no furo 3). Ele aparece com 📌 sempre que o exercício entra num treino.',
      'Crie exercícios personalizados e, na versão web, adicione uma foto a eles.',
    ],
  },
  {
    id: 'treinador',
    title: 'Treinador e aluno',
    items: [
      'Defina seu @usuário no Perfil: é por ele que um treinador convida você.',
      'Na aba Trainer, o treinador convida alunos e, depois do aceite, vê o histórico deles e cria rotinas para eles.',
      'As rotinas do treinador aparecem para o aluno como "Do treinador" e só o treinador as edita.',
      'Qualquer um dos dois pode encerrar o vínculo.',
    ],
  },
  {
    id: 'social',
    title: 'Social',
    items: [
      'Em Feed → Pessoas, siga alguém pelo @usuário. Perfil privado precisa aprovar o pedido.',
      'O Feed mostra os treinos finalizados de quem você segue: curta e comente.',
      'Toque no nome de alguém para abrir o perfil, ver os treinos e as rotinas e copiar uma rotina para as suas.',
      'No Perfil você pode deixar sua conta privada.',
    ],
  },
  {
    id: 'instalar',
    title: 'Instalar no celular e usar offline',
    items: [
      'Android (Chrome): abra o site e toque em ⋮ → Instalar app.',
      'iPhone (Safari): toque em Compartilhar → Adicionar à Tela de Início.',
      'Sem internet o app continua funcionando: os treinos ficam no aparelho e sincronizam quando a rede voltar.',
      'Feed, Trainer e Pessoas precisam de internet.',
    ],
  },
  {
    id: 'conta',
    title: 'Conta',
    items: [
      'Troque a senha no Perfil, em Senha.',
      'Esqueceu a senha? Na tela de entrada, use "Esqueci minha senha" para receber um código por email.',
      'Ao sair, se houver alterações ainda não sincronizadas, o app avisa antes de apagar os dados deste aparelho.',
    ],
  },
];
