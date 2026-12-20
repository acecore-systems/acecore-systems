---
title: "RedmineプラグインからGitHubの設計書を読む。複数リポジトリと改名に対応する設計"
description: "Redmineで案件別にGitHubの設計書を表示する方法。両方の権限を満たす条件と、リポジトリ改名後の旧リンクをテストします。"
date: "{{PUBLISH_DATE}}"
author: gui
image: /images/insights/covers/vitepress-to-starlight-migration-cover-v2.webp
tags: ["Redmine", "GitHub", "Ruby"]
processFigure:
  eyebrow: 構成図
  title: "文書を開くまでの権限判定"
  steps:
    - title: "プロジェクト"
      description: "閲覧権限を判定"
      icon: i-lucide-inbox
    - title: "対応表"
      description: "リポジトリIDで照合"
      icon: i-lucide-settings
    - title: "文書一覧・本文"
      description: "許可された資料だけ返す"
      icon: i-lucide-check
---

一つの案件にWeb、アプリ、APIのリポジトリがあると、設計書の入口が三つになります。Redmineに入口を集めるとき、プロジェクトを見られる人全員がすべての資料を読めるとは限りません。

RedmineにGitHubの設計書ビューアを組み込む人が、改名後にも別のリポジトリを誤表示しない参照処理を作ります。

確認日　2026年12月21日

## 表示名をキーにすると改名で壊れる

GitHub側の数値IDを保管し、旧名は既存リンクを解決するためだけに使います。Redmineのプロジェクト権限と、今の利用者が読めるリポジトリの両方を確認します。ここでは外部APIの結果を集合で置き換えます。

Python 3.13 で、次のコードを `example.py` に保存し、`python example.py` を実行します。

```python
projects = {"web": {11, 12}, "mobile": {12, 15}}
aliases = {"old-api": 12, "api": 12, "docs": 11}
def resolve(project, name, allowed_projects, readable):
    if project not in allowed_projects:
        return None
    repo = aliases.get(name)
    if repo not in projects.get(project, set()) or repo not in readable:
        return None
    return repo
tests = [
    ("web","old-api",{"web"},{12}),
    ("web","api",{"web"},{11}),
    ("web","api",{"mobile"},{12}),
    ("mobile","docs",{"mobile"},{11})]
results = [resolve(*t) for t in tests]
assert results == [12, None, None, None]
print(results)
```

実行結果

```text
[12, None, None, None]
```

旧名でも両方の条件を満たす最初のケースだけが通ります。改名後に別のリポジトリが旧名を再利用した場合は、現在の名前から推測せず、保存したIDと照合できなければ案内を止めます。

仕様の確認には[Redmineプラグインの作成手順](https://www.redmine.org/projects/redmine/wiki/Plugin_Tutorial)を使います。

## 一覧と本文で同じ判定を使う

プラグインでは init.rb に権限を登録し、一覧と本文の両アクションでプロジェクトを解決してから権限を判定します。下の抜粋は登録部分です。GitHub側の確認と文書の取得はコントローラーから共通の処理を呼び出します。共有サービスの取得権限を個人の閲覧権限として使わないようにします。

実例では4プロジェクトに16リポジトリを関連付けました。最初は2件で、一覧、本文URLの直接表示、旧ブックマーク、権限変更後の再表示を試すと、判定が抜けた経路を見つけやすくなります。

以下は組み込み用の抜粋です。上の実行結果には含みません。

```ruby
# Redmine::Plugin.register ブロック内の例
project_module :repository_docs do
  permission :view_repository_docs,
             { repository_docs: [:index, :show] },
             read: true
end
```

[GitHubのリポジトリ取得API](https://docs.github.com/en/rest/repos/repos#get-a-repository)も参照してください。

## 表示名が別のリポジトリに再利用されたら

plugins/repository_docs/init.rbに先ほどの権限を登録し、config/routes.rbでprojects/:project_id/docs/:idをrepository_docs#showにつなぎます。コントローラーでfind_projectとauthorizeを先に実行します。idはプロジェクトに紐付いた設定のIDに限定し、所有者名とパスを直接リクエストから受け取りません。

[Redmineのプラグイン構成](https://www.redmine.org/projects/redmine/wiki/Plugin_Tutorial)、[GitHubのコンテンツ取得API](https://docs.github.com/ja/rest/repos/contents)で、利用する機能の仕様を確認できます。

空の作業フォルダで次のコードを `lab.py` に保存し、Python 3.13 で `python lab.py` を実行します。

```python
from urllib.parse import quote
bindings={(3,1):(12,"guide/start here.md")}
fetched=[]
def show(project,setting,can_view,lookup):
    row=bindings.get((project,setting))
    if not can_view or not row: return None
    expected,path=row
    repo=lookup(expected)
    if not repo or repo["id"]!=expected: return None
    owner,name=repo["full_name"].split("/")
    url="/repos/"+quote(owner,safe="")+"/"+quote(name,safe="")+"/contents/"+quote(path)
    fetched.append(url)
    return url
ok=lambda n: {"id":n,"full_name":"org/new"}
assert show(3,1,False,ok) is None
assert show(4,1,True,ok) is None
assert show(3,1,True,lambda n:None) is None
assert show(3,1,True,lambda n:{"id":99,"full_name":"org/old"}) is None
show(3,1,True,ok)
assert len(fetched)==1
print(fetched)
```

検証結果

```text
['/repos/org/new/contents/guide/start%20here.md']
```

lookupは閲覧者のGitHub権限で取得したリポジトリ情報を返す関数です。実接続では同じ権限でContents APIを呼び、refに確認したコミットを指定します。取得時の403や404は非表示とし、権限確認前にキャッシュを返しません。Markdownの生HTMLを無効にし、表示用HTMLもサニタイズします。テストで記録するのは取得予定のパスまでです。

関連記事　[社内画面の閲覧範囲](/insights/private-dashboard-access-and-aggregation/)
