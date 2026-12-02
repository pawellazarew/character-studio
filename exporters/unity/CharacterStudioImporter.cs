// Character Studio 0.1.0. Copy Unity/ into Assets, select character-studio.json, use the Assets menu.
using System;
using System.IO;
using System.Linq;
using UnityEngine;
using UnityEditor;
using UnityEditor.Animations;

public static class CharacterStudioImporter
{
    [Serializable] public class Manifest
    {
        public string id;
        public float pixelsPerUnit;
        public float pivotX, pivotY;
        public bool pixelArt;
        public Clip[] animations;
    }
    [Serializable] public class Clip
    {
        public string id;
        public float fps;
        public bool loop;
        public string[] files;
    }

    [MenuItem("Assets/Character Studio/Создать персонажа", true)]
    public static bool CanImport() => AssetDatabase.GetAssetPath(Selection.activeObject).EndsWith("/character-studio.json", StringComparison.Ordinal);

    [MenuItem("Assets/Character Studio/Создать персонажа")]
    public static void ImportSelected()
    {
        try { Selection.activeObject = ImportFromPath(AssetDatabase.GetAssetPath(Selection.activeObject)); }
        catch (Exception e) { Debug.LogException(e); EditorUtility.DisplayDialog("Character Studio", e.Message, "OK"); }
    }

    public static GameObject ImportFromPath(string manifestPath)
    {
        var data = JsonUtility.FromJson<Manifest>(File.ReadAllText(manifestPath));
        if (data == null || data.animations == null || data.animations.Length == 0 || data.pixelsPerUnit <= 0)
            throw new InvalidDataException("Некорректный manifest Character Studio.");
        string folder = Path.GetDirectoryName(manifestPath).Replace('\\', '/');
        string generated = folder + "/Generated";
        if (!AssetDatabase.IsValidFolder(generated)) AssetDatabase.CreateFolder(folder, "Generated");
        string controllerPath = AssetDatabase.GenerateUniqueAssetPath(generated + "/" + data.id + ".controller");
        var controller = AnimatorController.CreateAnimatorControllerAtPath(controllerPath);
        Sprite firstSprite = null;
        foreach (var source in data.animations)
        {
            if (source.files == null || source.files.Length == 0 || source.fps <= 0)
                throw new InvalidDataException("Пустая анимация: " + source.id);
            var sprites = new Sprite[source.files.Length];
            for (int i = 0; i < source.files.Length; i++)
            {
                string imagePath = folder + "/" + source.files[i];
                var importer = AssetImporter.GetAtPath(imagePath) as TextureImporter;
                if (importer == null) throw new FileNotFoundException("Не найден кадр", imagePath);
                importer.textureType = TextureImporterType.Sprite;
                importer.spriteImportMode = SpriteImportMode.Single;
                importer.spritePixelsPerUnit = data.pixelsPerUnit;
                importer.mipmapEnabled = false;
                importer.alphaIsTransparency = true;
                importer.textureCompression = TextureImporterCompression.Uncompressed;
                importer.npotScale = TextureImporterNPOTScale.None;
                importer.filterMode = data.pixelArt ? FilterMode.Point : FilterMode.Bilinear;
                var settings = new TextureImporterSettings();
                importer.ReadTextureSettings(settings);
                settings.spriteAlignment = (int)SpriteAlignment.Custom;
                settings.spritePivot = new Vector2(data.pivotX, data.pivotY);
                importer.SetTextureSettings(settings);
                importer.SaveAndReimport();
                sprites[i] = AssetDatabase.LoadAssetAtPath<Sprite>(imagePath);
                if (sprites[i] == null) throw new InvalidDataException("Не импортирован спрайт " + imagePath);
            }
            if (firstSprite == null) firstSprite = sprites[0];
            var clip = new AnimationClip { name = source.id, frameRate = source.fps };
            var keys = new ObjectReferenceKeyframe[sprites.Length + 1];
            for (int i = 0; i < sprites.Length; i++) keys[i] = new ObjectReferenceKeyframe { time = i / source.fps, value = sprites[i] };
            keys[sprites.Length] = new ObjectReferenceKeyframe { time = sprites.Length / source.fps, value = source.loop ? sprites[0] : sprites[sprites.Length - 1] };
            var binding = new EditorCurveBinding { path = "", type = typeof(SpriteRenderer), propertyName = "m_Sprite" };
            AnimationUtility.SetObjectReferenceCurve(clip, binding, keys);
            var clipSettings = AnimationUtility.GetAnimationClipSettings(clip);
            clipSettings.loopTime = source.loop;
            AnimationUtility.SetAnimationClipSettings(clip, clipSettings);
            string clipPath = AssetDatabase.GenerateUniqueAssetPath(generated + "/" + source.id + ".anim");
            AssetDatabase.CreateAsset(clip, clipPath);
            controller.AddMotion(clip);
        }
        var obj = new GameObject(data.id);
        try
        {
            obj.AddComponent<SpriteRenderer>().sprite = firstSprite;
            obj.AddComponent<Animator>().runtimeAnimatorController = controller;
            string prefabPath = AssetDatabase.GenerateUniqueAssetPath(generated + "/" + data.id + ".prefab");
            var prefab = PrefabUtility.SaveAsPrefabAsset(obj, prefabPath);
            AssetDatabase.SaveAssets();
            Debug.Log("CHARACTER_STUDIO_IMPORT_OK " + prefabPath + " clips=" + data.animations.Length);
            return prefab;
        }
        finally { UnityEngine.Object.DestroyImmediate(obj); }
    }

    // For batch verification: -executeMethod CharacterStudioImporter.VerifyImport
    // -characterStudioManifest Assets/CharacterStudio/character-studio.json
    public static void VerifyImport()
    {
        var args = Environment.GetCommandLineArgs();
        int i = Array.IndexOf(args, "-characterStudioManifest");
        if (i < 0 || i + 1 >= args.Length) throw new ArgumentException("Нужен -characterStudioManifest");
        var prefab = ImportFromPath(args[i + 1]);
        var clips = prefab.GetComponent<Animator>().runtimeAnimatorController.animationClips;
        if (clips.Length == 0 || clips.Any(c => c.length <= 0 || AnimationUtility.GetObjectReferenceCurveBindings(c).Length == 0))
            throw new InvalidDataException("Отсутствуют кадры или длительность анимации.");
        var renderer = prefab.GetComponent<SpriteRenderer>();
        if (renderer.sprite == null) throw new InvalidDataException("Пустой SpriteRenderer.");
        Debug.Log("CHARACTER_STUDIO_VERIFY_OK clips=" + clips.Length);
    }
}
