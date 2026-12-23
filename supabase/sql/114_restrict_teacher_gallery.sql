-- Professores recebem somente fotos marcadas diretamente em foto_pessoa.
-- Mantem integralmente as outras regras (admin, escola, gestor, familia).
CREATE OR REPLACE FUNCTION public.fotos_visiveis()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT f.id
  FROM public.fotos f
  WHERE
    (SELECT mp.role FROM public.meu_perfil() mp) IN ('admin', 'super_admin')
    OR (
      (SELECT mp.role FROM public.meu_perfil() mp) IN ('proprietario', 'diretor')
      AND f.evento_id IN (
        SELECT e.id
        FROM public.eventos e
        WHERE e.escola_id IN (SELECT public.escolas_visiveis())
      )
    )
  UNION
  SELECT fa.foto_id
  FROM public.foto_aluno fa
  WHERE (SELECT mp.role FROM public.meu_perfil() mp) IS DISTINCT FROM 'professor'
    AND fa.aluno_id IN (SELECT ma.aluno_id FROM public.meus_alunos() ma)
  UNION
  SELECT fp.foto_id
  FROM public.foto_pessoa fp
  WHERE fp.user_id = auth.uid();
$function$;
