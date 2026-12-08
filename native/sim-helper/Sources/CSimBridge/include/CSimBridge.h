// Pont Objective-C vers CoreSimulator (fiche 337). Tout passe par le runtime Objective-C
// (NSClassFromString, sélecteurs) : aucune édition de liens avec un cadriciel privé, et une
// exception levée par un mandataire distant devient une NSError au lieu d'arrêter l'aide.
#import <CoreGraphics/CoreGraphics.h>
#import <Foundation/Foundation.h>
#import <IOSurface/IOSurfaceRef.h>
#import <mach/mach.h>

NS_ASSUME_NONNULL_BEGIN

@interface BSDevice : NSObject

/// Charge CoreSimulator (une fois) et ouvre l'appareil `udid` de l'ensemble par défaut.
+ (nullable instancetype)openUDID:(NSString *)udid
                     developerDir:(NSString *)developerDir
                            error:(NSError **)error;

/// Version de CoreSimulator chargée (CFBundleVersion), ex. « 1155.4 ».
@property(class, nonatomic, readonly, nullable) NSString *coreSimulatorVersion;

/// État CoreSimulator (3 = démarré).
@property(nonatomic, readonly) unsigned long long state;
/// Taille de l'écran principal en pixels, et échelle (pixels par point).
@property(nonatomic, readonly) CGSize screenPixels;
@property(nonatomic, readonly) float screenScale;
@property(nonatomic, readonly) NSString *name;

/// Port Mach d'un service de l'appareil (espace de noms de l'appareil) ; MACH_PORT_NULL en cas d'échec.
- (mach_port_t)lookupService:(NSString *)service error:(NSError **)error;

/// Surface de l'écran principal, telle que le simulateur la tient à jour (lecture directe).
- (nullable IOSurfaceRef)copyMainSurfaceWithError:(NSError **)error CF_RETURNS_RETAINED;

/// Appelle `frame` à chaque image présentée et `surface` à chaque changement de surface, sur `queue`.
/// Rend un jeton à passer à `stopFrames:`, ou nil en cas d'échec.
- (nullable NSUUID *)startFramesOnQueue:(dispatch_queue_t)queue
                                  frame:(void (^)(void))frame
                                surface:(void (^)(IOSurfaceRef _Nullable))surface
                                  error:(NSError **)error;
- (void)stopFrames:(NSUUID *)token;

/// Appelle `handler` quand l'appareil change d'état (arrêt…), sur `queue`.
- (void)onStateChangeOnQueue:(dispatch_queue_t)queue handler:(void (^)(unsigned long long state))handler;

/// Envoie une requête du traducteur d'accessibilité au service de l'appareil (fiche 340) ; la
/// réponse (ou nil) arrive sur `queue`. NO, avec l'erreur, si l'envoi lui-même échoue.
- (BOOL)sendAccessibilityRequest:(id)request
                         onQueue:(dispatch_queue_t)queue
                      completion:(void (^)(id _Nullable response))completion
                           error:(NSError **)error;

@end

/// Domaine des erreurs `BSAccessibility`.
extern NSString *const BSAccessibilityErrorDomain;
/// Code d'erreur `BSAccessibility` : le service d'accessibilité n'a pas répondu à temps.
extern const NSInteger BSAccessibilityTimeout;
/// Code d'erreur `BSAccessibility` : le service a répondu sans réponse exploitable (réponse vide,
/// ou attributs qui ne sont pas un dictionnaire).
extern const NSInteger BSAccessibilityNoAnswer;

/// Lecture de l'accessibilité de l'appareil (fiche 340, ADR-0090) : requêtes du traducteur
/// d'Apple (`AccessibilityPlatformTranslation`, chargé à l'exécution) envoyées par CoreSimulator,
/// comme le fait Simulator.app. Numéros des requêtes et des attributs relevés dans idb (MIT).
/// À n'appeler que d'une seule file à la fois.
@interface BSAccessibility : NSObject

/// Charge le cadriciel (une fois par processus) ; nil, avec l'erreur, s'il manque.
- (nullable instancetype)initWithDevice:(BSDevice *)device error:(NSError **)error;

/// L'élément racine de l'application au premier plan de l'écran principal ; nil sans erreur si le
/// service n'en donne pas (réponse sans application, ou pas de réponse du tout : sur un simulateur
/// neuf, pendant la mise en route de son accessibilité).
- (nullable id)frontmostWithTimeout:(NSTimeInterval)timeout
                             error:(NSError **)error __attribute__((swift_error(nonnull_error)));

/// Les attributs demandés (numéros du traducteur) d'un élément, en une requête : numéro → valeur.
/// Un dictionnaire vide : aucune valeur. Pas de réponse, ou une réponse qui n'est pas un
/// dictionnaire : erreur `BSAccessibilityNoAnswer` (jamais un élément vide à la place).
- (nullable NSDictionary<NSNumber *, id> *)attributes:(NSArray<NSNumber *> *)attributes
                                            ofElement:(id)element
                                              timeout:(NSTimeInterval)timeout
                                                error:(NSError **)error;

/// Identité d'un élément (processus et objet), pour ne jamais parcourir deux fois le même.
+ (NSString *)identityOfElement:(id)element;

/// Processus de l'application qui porte l'élément ; -1 s'il ne le dit pas.
+ (pid_t)processOfElement:(id)element;

@end

NS_ASSUME_NONNULL_END
