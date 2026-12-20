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

## 表示名をキーにすると改名で壊れる

GitHub側の数値IDを保管し、旧名は既存リンクを解決するためだけに使います。Redmineのプロジェクト権限と、今の利用者が読めるリポジトリの両方を確認します。ここでは外部APIの結果を集合で置き換えます。

Python 3.13 での実行例です。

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

## 参考資料

- [Redmineプラグインの作成手順](https://www.redmine.org/projects/redmine/wiki/Plugin_Tutorial)
- [GitHubのリポジトリ取得API](https://docs.github.com/en/rest/repos/repos#get-a-repository)
- [社内画面の閲覧範囲](/insights/private-dashboard-access-and-aggregation/)
